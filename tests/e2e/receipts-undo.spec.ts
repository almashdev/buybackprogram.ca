import { expect, test } from '@playwright/test';
import { axe, db, idCard, newsRead, noNotice, shape, staffCookie } from './helpers';

// 0184: an expense gets its receipt and its pay back, a repeating cost waits for Finance, and a wrong step on a sale is undone without a message.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());

test('Finance adds an expense a colleague paid, its receipt and the pay back', async ({ page }) => {
  const w = page.viewportSize()!.width, sql = db(), vendor = `Courier ${w}-${Date.now().toString(36)}`;
  try {
    await staffCookie('intake'); await noNotice(page); await page.context().addCookies([cookie(await staffCookie('finance'))]); await newsRead('finance');
    await page.goto('/staff/money');
    const card = page.locator('#expenses');
    await card.getByLabel('Date paid').fill(today); await card.getByLabel('Total paid in dollars').first().fill('113.00'); await card.getByLabel('GST/HST on the bill').first().fill('13.00');
    await card.getByLabel('Who paid').selectOption({ label: 'E2E intake, with their own money' }); await card.getByLabel('Paid to').fill(vendor);
    await card.getByLabel(/It comes back every month/).check(); await card.getByRole('button', { name: 'Add the expense' }).click();
    await expect.poll(async () => (await sql`select count(*)::int n from app.expense where vendor = ${vendor}`)[0]!.n).toBe(1);
    await page.goto('/staff/money?show=check');
    const row = page.locator('#check tr').filter({ hasText: vendor });
    await expect(row).toBeVisible(); await axe(page, 'expenses to check'); await shape(page, 'expenses to check');
    await page.screenshot({ path: `test-results/receipts-check-${w}.png`, fullPage: true });
    await row.getByText('Add the receipt').click();
    await row.locator('input[type=file]').first().setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: await idCard('Courier receipt') });
    await expect.poll(async () => (await sql`select count(*)::int n from app.document d join app.expense e on e.id = d.expense_id where e.vendor = ${vendor} and d.kind = 'receipt'`)[0]!.n, { timeout: 15_000 }).toBe(1);
    await page.goto('/staff/money');
    const line = page.locator('#expenses tr').filter({ hasText: vendor }).filter({ hasText: 'not paid back' });
    await expect(line.getByRole('link', { name: 'Open the receipt' })).toBeVisible();
    const href = (await line.getByRole('link', { name: 'Open the receipt' }).getAttribute('href'))!, file = await page.request.get(href);
    expect([file.status(), file.headers()['content-type']]).toEqual([200, 'image/jpeg']);
    await line.getByText('Record the pay back').click(); await line.getByLabel('Day it was paid back').fill(today); await line.getByRole('button', { name: /^Paid back/ }).click();
    await expect(page.locator('#expenses tr').filter({ hasText: vendor }).filter({ hasText: `paid back ${today}` })).toBeVisible();
    await axe(page, 'Money'); await shape(page, 'Money');
    await page.screenshot({ path: `test-results/receipts-money-${w}.png`, fullPage: true });
  } finally { await sql.end(); }
});

test('Intake undoes a device received on the wrong sale: the sale goes back and nobody is told', async ({ page }) => {
  const w = page.viewportSize()!.width, sql = db();
  try {
    const email = `e2e-step-${Math.random().toString(36).slice(2)}@example.test`;
    const seller = (await sql`insert into app.seller (email, name, payout_method, payout_detail) values (${email}, 'Robin Example', 'etransfer', 'pay@example.test') returning id`)[0]!.id as string;
    const s = (await sql`insert into app.sale (code, title, offer_cents, status, seller_id, expires_at, offered_at, accepted_at, contact) values (app.sale_code(), 'MacBook Air', 30500, 'accepted', ${seller}, now() + interval '5 days', now(), now(), ${sql.json({ name: 'Robin Example', email })}) returning id`)[0]!;
    await sql`insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) values (${s.id}, 1, 'MacBook Air', 'good', 30500)`;
    await sql`insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) values (${s.id}, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Robin Example', '{}')`;
    await noNotice(page); await page.context().addCookies([cookie(await staffCookie('intake'))]); await newsRead('intake');
    page.on('dialog', (d) => void d.accept());
    await page.goto(`/staff/sales/${s.id}`);
    await page.getByRole('button', { name: /Receive it now/ }).click();
    const card = page.locator('#steps');
    await card.getByText('Undo a step or correct its time').click();
    await axe(page, 'a sale with a step to set right'); await shape(page, 'a sale with a step to set right');
    await card.scrollIntoViewIfNeeded(); await card.screenshot({ path: `test-results/step-card-${w}.png` });
    await card.getByLabel(/What was wrong with/).fill('Wrong sale'); await card.getByRole('button', { name: /^Undo "/ }).click();
    await expect.poll(async () => (await sql`select status from app.sale where id = ${s.id}`)[0]!.status).toBe('accepted');
    await expect(page.getByText(/undone, back to accepted/)).toBeVisible(); await expect(card).toContainText('Why: Wrong sale');
    expect((await sql`select count(*)::int n from app.notification_outbox where status = 'queued' and to_address = ${email}`)[0]!.n).toBe(0);
    await page.screenshot({ path: `test-results/step-undone-${w}.png`, fullPage: true });
  } finally { await sql.end(); }
});

test('the app: the same receipt and the same undo with a phone key, and only for the roles that have them', async ({ playwright, baseURL }) => {
  const sql = db(), vendor = `App courier ${crypto.randomUUID().slice(0, 8)}`, c = await playwright.request.newContext({ baseURL });
  const key = async (role: 'finance' | 'intake') => { await staffCookie(role); return (await sql`select app.api_token_new(id, 'e2e phone', 'write', null, 1) ->> 'token' as t from app.staff where role = ${role} and email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.t as string; };
  try {
    const fin = await key('finance'), intake = await key('intake'), head = (k: string) => ({ authorization: `Bearer ${k}` });
    const ops = (name: string, values: object, k = fin) => c.post('/api/m/v1/staff/ops/do', { headers: head(k), data: { name, values } });
    expect((await ops('expense_add', { spent_on: today, category: 'shipping', amount_cents: '11.30', tax_cents: '1.30', vendor, paid_by: '', repeat: true, paid_from: '1010' })).status()).toBe(200);
    const id = (await sql`select id from app.expense where vendor = ${vendor}`)[0]!.id as string;
    const check = async () => (await c.get('/api/m/v1/staff/ops/page/money?show=check', { headers: head(fin) })).text();
    expect(await check()).toContain(vendor);
    const send = (k: string, buffer: Buffer) => c.post('/api/m/v1/staff/sale-file', { headers: { ...head(k), 'idempotency-key': crypto.randomUUID() }, multipart: { kind: 'receipt', expense_id: id, file: { name: 'r.jpg', mimeType: 'image/jpeg', buffer } } });
    const jpg = await idCard('App receipt');
    expect((await send(intake, jpg)).status()).toBeGreaterThanOrEqual(400); expect((await send(fin, Buffer.from('not a picture'))).status()).toBeGreaterThanOrEqual(400);
    expect((await send(fin, jpg)).status()).toBe(200); expect(await check()).not.toContain(vendor);
    const doc = (await sql`select id from app.document where expense_id = ${id}`)[0]!.id as string;
    expect((await c.get(`/api/m/v1/staff/ops/file/${doc}`, { headers: head(fin) })).status()).toBe(200);
    expect((await c.get(`/api/m/v1/staff/ops/file/${doc}`, { headers: head(intake) })).status()).toBe(404);
    const s = (await sql`insert into app.sale (code, title, offer_cents, status, expires_at, offered_at, accepted_at, contact) values (app.sale_code(), 'MacBook Air', 30500, 'accepted', now() + interval '5 days', now(), now(), ${sql.json({ name: 'Robin Example', email: 'e2e-app-step@example.test' })}) returning id`)[0]!;
    await sql`insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) values (${s.id}, 1, 'MacBook Air', 'good', 30500)`;
    await sql`insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) values (${s.id}, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Robin Example', '{}')`;
    const act = (k: string, name: string, hidden: object, values: object) => c.post('/api/m/v1/staff/desk/act', { headers: head(k), data: { name, hidden, values } });
    const desk = async () => (await (await c.get(`/api/m/v1/staff/sale-desk/${s.id}`, { headers: head(intake) })).json()).data;
    expect((await act(intake, 'intake_receive', { id: s.id }, {})).status()).toBe(200);
    const undo = (await desk()).step_fix.acts.find((a: { name: string }) => a.name === 'sale_step_undo');
    expect(undo.label).toBe('Undo "Received"');
    expect((await act(fin, undo.name, undo.values, { reason: 'Wrong sale' })).status()).toBeGreaterThanOrEqual(400);
    expect((await act(intake, undo.name, undo.values, { reason: 'Wrong sale' })).status()).toBe(200);
    const after = await desk(); expect(after.sale.status).toBe('accepted'); expect(after.step_fix.fixes[0]).toContain('Why: Wrong sale');
  } finally { await c.dispose(); await sql.end(); }
});
