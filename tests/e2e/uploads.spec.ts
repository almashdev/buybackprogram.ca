import { expect, test, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, staffCookie } from './helpers';

// REQ-112: many photos picked at once go out behind the person, who moves on. A step that needs them waits for them, the person
// does not. The same photo sent twice is stored once, and only the account that sent it gets its answer.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pics = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: PNG }));
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };

async function sale(status: string): Promise<{ id: string; token: string; device: string }> {
  const sql = db();
  try {
    const s = (await sql`insert into app.sale (code, title, offer_cents, status, expires_at, offered_at, accepted_at, contact) values (app.sale_code(), 'MacBook Air', 30500, ${status}, now() + interval '5 days', now(), now(), ${sql.json({ name: 'Avery Example', email: 'e2e-photos@example.test' })}) returning id, token`)[0]!;
    const d = (await sql`insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents, serial) values (${s.id}, 1, 'MacBook Air', 'good', 30500, 'E2EPHOTOS') returning id`)[0]!;
    await sql`insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) values (${s.id}, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Avery Example', '{}')`;
    return { id: s.id as string, token: s.token as string, device: d.id as string };
  } finally { await sql.end(); }
}
const count = async (id: string, kind: string) => { const sql = db(); try { return (await sql`select count(*)::int n from app.document where sale_id = ${id} and kind = ${kind}`)[0]!.n as number; } finally { await sql.end(); } };
/** A slow phone: nothing arrives until `open` is called. */
async function slow(page: Page): Promise<() => void> { let open = () => {}; const gate = new Promise<void>((r) => { open = r; }); await page.route('**/api/upload', async (r) => { await gate; await r.continue(); }); return open; }

test('a seller picks several photos, goes to another page, and finds them saved', async ({ page }) => {
  const s = await sale('label_sent'); await noNotice(page); const open = await slow(page);
  await page.goto(`/sale/${s.token}`);
  const pick = page.getByTestId('device-photos-input');
  await expect(pick).toHaveAttribute('multiple', ''); expect(await pick.getAttribute('capture')).toBeNull();
  await pick.setInputFiles(pics(3));
  await expect(page.getByTestId('device-photos').getByRole('listitem')).toHaveCount(3);
  await axe(page, 'a sale with photos on their way');
  await page.getByTestId('device-photos').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/uploads-seller-${page.viewportSize()!.width}.png` });
  await page.goto('/contact');
  await expect(page.getByTestId('upload-tray')).toBeVisible();
  expect(await count(s.id, 'device_photo')).toBe(0);
  open();
  await expect.poll(() => count(s.id, 'device_photo')).toBe(3);
  await expect(page.getByTestId('upload-tray')).toHaveCount(0);
  await page.goto(`/sale/${s.token}`);
  await expect(page.getByTestId('photo-grid').getByRole('img')).toHaveCount(3);
});

test('Intake finishes the inspection with photos on their way: it is finished when they are in', async ({ page }) => {
  const s = await sale('received'); await noNotice(page); await page.context().addCookies([cookie(await staffCookie('intake'))]);
  const sql = db();
  try {
    await newsRead('intake');
    const staff = (await sql`select id from app.staff where role = 'intake' and email like 'e2e-intake-%' order by created_at desc limit 1`)[0]!.id as string;
    await sql`select app.door(${staff}, 'aal2', 'staff_do', 'intake_grade', ${sql.json({ device_id: s.device, condition: 'good', serial: 'E2EPHOTOS', lock_state: 'none', wipe_method: 'drive_erased' })})`;
    const open = await slow(page);
    page.on('dialog', (d) => void d.accept());
    await page.goto(`/staff/sales/${s.id}`);
    await page.getByTestId('inspection-photos-input').setInputFiles(pics(3));
    await expect(page.getByTestId('inspection-photos').getByRole('listitem')).toHaveCount(3);
    await page.getByTestId('inspection-photos').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/uploads-intake-${page.viewportSize()!.width}.png` });
    await page.getByRole('button', { name: 'Finish the inspection' }).click();
    await expect(page.getByText('Saves by itself when your photos arrive. You can carry on.')).toBeVisible();
    const status = async () => (await sql`select status from app.sale where id = ${s.id}`)[0]!.status;
    await page.goto('/staff/intake');
    await expect(page.getByTestId('upload-tray')).toBeVisible();
    expect(await status(), 'never finished without its photos').toBe('received');
    open();
    await expect.poll(() => count(s.id, 'intake_photo')).toBe(3);
    await expect.poll(status, { timeout: 20_000 }).not.toBe('received');
  } finally { await sql.end(); }
});

test('a photo sent twice is stored once, and another account gets nothing of it', async ({ playwright, baseURL }) => {
  const a = await sale('label_sent'), b = await sale('received'), key = crypto.randomUUID();
  const send = async (fields: Record<string, string>, k: string, as?: string) => {
    const c = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL!, 'idempotency-key': k, ...(as ? { cookie: as } : {}) } });
    try { const r = await c.post('/api/upload', { multipart: { ...fields, file: { name: 'p.png', mimeType: 'image/png', buffer: PNG } } }); return { status: r.status(), id: ((await r.json()) as { id?: string }).id }; } finally { await c.dispose(); }
  };
  const mine = { kind: 'device_photo', token: a.token }, first = await send(mine, key), again = await send(mine, key);
  expect([first.status, again.status]).toEqual([201, 201]); expect(again.id).toBe(first.id); expect(await count(a.id, 'device_photo')).toBe(1);
  // the same key from another sale is another photo, and a wrong link or nobody gets nothing
  const other = await send({ kind: 'device_photo', token: b.token }, key);
  expect(other.id).not.toBe(first.id);
  expect((await send({ kind: 'device_photo', token: 'f'.repeat(32) }, key)).status).toBe(404);
  const staff = { kind: 'intake_photo', sale_id: b.id };
  expect((await send(staff, key)).status).toBe(401);
  expect((await send(staff, key, await staffCookie('sales'))).status).toBe(403);
  expect(await count(b.id, 'intake_photo')).toBe(0);
});

/** What a report kept: how many pictures, and of whom. */
const kept = async (word: string) => { const sql = db(); try { return (await sql`select jsonb_array_length(screenshots)::int n from app.bug_report where happened like ${`%${word}%`}`).map((r) => r.n as number); } finally { await sql.end(); } };

test('a bug report with pictures: press Send, go on, and it arrives with its pictures', async ({ page }) => {
  await noNotice(page); await page.context().addCookies([cookie(await staffCookie('sales'))]); await newsRead('sales');
  let open = () => {}; const gate = new Promise<void>((r) => { open = r; });
  // only the pictures are slow
  await page.route('**/api/bug-report', async (r) => { if (r.request().headers()['idempotency-key']) await gate; await r.continue(); });
  const word = `e2e-${crypto.randomUUID()}`;
  await page.goto('/staff/leads');
  // on a phone the button stands in the menu
  if (page.viewportSize()!.width < 500) await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByTestId('bug-report-open').click();
  await page.getByTestId('bug-report-happened').fill(`The list went blank after a press, ${word}`);
  await page.getByTestId('bug-report-sev-annoying').check();
  await page.getByTestId('bug-report-photos-input').setInputFiles(pics(3));
  // ours, and the picture of the page the button takes by itself where the browser lets it
  await expect.poll(() => page.getByTestId('bug-report-photos').getByRole('listitem').count()).toBeGreaterThanOrEqual(3);
  await axe(page, 'a bug report with pictures');
  await page.screenshot({ path: `test-results/bug-${page.viewportSize()!.width}.png` });
  await page.getByTestId('bug-report-send').click();
  await expect(page.getByTestId('bug-report-dialog')).toContainText('on its way');
  await page.goto('/staff/todos');
  await expect(page.getByTestId('upload-tray')).toBeVisible();
  expect(await kept(word)).toEqual([]);
  open();
  await expect.poll(() => kept(word), { timeout: 20_000 }).toHaveLength(1);
  expect((await kept(word))[0]).toBeGreaterThanOrEqual(3);
});

test('the app: a picture and its report with a phone key, and the live map only for the roles that have it', async ({ playwright, baseURL }) => {
  const key = async (role: 'sales' | 'intake', scope: string) => {
    await staffCookie(role); const sql = db();
    try { return (await sql`select app.api_token_new(id, 'e2e phone', ${scope}, null, 1) ->> 'token' as t from app.staff where role = ${role} and email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.t as string; } finally { await sql.end(); }
  };
  const sales = await key('sales', 'write'), intake = await key('intake', 'write'), reader = await key('sales', 'read');
  const c = await playwright.request.newContext({ baseURL });
  try {
    const group = crypto.randomUUID(), word = `e2e-${crypto.randomUUID()}`, url = '/api/m/v1/staff/bug-report';
    const shot = (k: string | null, idem: string) => c.post(url, { headers: { 'idempotency-key': idem, ...(k ? { authorization: `Bearer ${k}` } : {}) }, multipart: { group, kind: 'upload', shot: pics(1)[0]! } });
    const report = (k: string, stored: unknown[]) => c.post(url, { headers: { authorization: `Bearer ${k}` }, multipart: { report: JSON.stringify({ happened: `The phone showed nothing, ${word}`, severity: 'annoying', portal: 'staff', page: '/staff/leads', group, logs: [], context: {}, stored }) } });
    expect((await shot(null, crypto.randomUUID())).status()).toBe(401);
    expect((await shot(reader, crypto.randomUUID())).status()).toBe(403);
    const idem = crypto.randomUUID(), one = await (await shot(sales, idem)).json(), two = await (await shot(sales, idem)).json();
    expect(one.data.shot.path).toMatch(/^bug-reports\//); expect(two.data.shot.path).toBe(one.data.shot.path);
    // another person cannot take the picture into a report of their own
    expect((await report(intake, [one.data.shot])).status()).toBe(200); expect(await kept(word)).toEqual([0]);
    const mine = await (await report(sales, [one.data.shot])).json();
    expect(mine.data.number).toBeTruthy(); expect((await kept(word)).sort()).toEqual([0, 1]);

    const ask = async (k: string, q: string) => { const r = await c.get(`/api/m/v1/staff/live-map/ask?${q}`, { headers: { authorization: `Bearer ${k}` } }); return { status: r.status(), body: await r.json() }; };
    const now = await ask(sales, 'now=1'); expect(now.status).toBe(200); expect(now.body.ok).toBe(true);
    const none = await ask(intake, 'now=1'); expect([none.status, none.body.code]).toEqual([404, 'not_found']);
  } finally { await c.dispose(); }
});
