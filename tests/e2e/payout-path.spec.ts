import { codeAt, newSecret } from '@almash/kit/src/auth/totp.ts';
import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { axe, db, noNotice, shape, staffCookie } from './helpers';

// A payout above the Finance limit, pressed through by every person who has a part in it (0179): the seller corrects their name and
// signs the bill of sale again, accepts the final offer, Finance prepares, another person approves, Finance marks it as sent with the
// bank's reference, the seller is told and the sale is Paid out. Once on the website, once with the calls the phone app makes.
// SHOTS_DIR=<folder> also saves a picture of each screen.
test.setTimeout(240_000);
const run = Date.now().toString(36), TYPO = 'Avery Exmaple', NAME = 'Avery Example', FINAL = 110000;
const PHONE = { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } as const;
const ADDRESS = { line1: '1 Example Street', city: 'Toronto', province: 'ON', postal: 'M5V 1A1' };
type Sql = ReturnType<typeof db>;
const idOf = async (sql: Sql, role: string) => (await sql`select id from app.staff where role = ${role} and email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.id as string;

/** A phone that was inspected and has a lower final offer, above the Finance limit. The bill of sale was signed with a typing mistake. */
async function inspected(sql: Sql, email: string): Promise<{ id: string; code: string; token: string; seller: string; session: string }> {
  const admin = await idOf(sql, 'admin'), sales = await idOf(sql, 'sales'), intake = await idOf(sql, 'intake');
  return sql.begin(async (t) => {
    const door = async (who: string, name: string, p: object) => (await t`select app.door(${who}, 'aal2', 'staff_do', ${name}, ${t.json(p as never)}) r`)[0]!.r;
    await t`update app.setting set value = 'false' where key = 'device_test_required'`; // the checklist has its own walk (sale-flow.spec.ts); put back below
    const quote = (await t`select app.quote_make('{"model": "iphone-13", "storage": "128GB", "condition": "like-new"}') ->> 'quote_id' q`)[0]!.q as string;
    const lead = (await t`select app.lead_capture(${t.json({ kind: 'sell', name: TYPO, email, dedupe_key: email, device: { route: 'mail' }, quote_id: quote })}) ->> 'id' l`)[0]!.l as string;
    await door(admin, 'offer_create', { lead_id: lead, unit_cents: FINAL + 10000 });
    const s = (await t`select id, code, token from app.sale where lead_id = ${lead}`)[0]!, id = s.id as string;
    await door(sales, 'offer_send', { id });
    await t`select app.seller_act(${s.token}, null, null, 'accept', ${t.json({ name: TYPO, address: ADDRESS, payout_method: 'etransfer', payout_detail: email, declares: { owner: true, not_stolen: true, signed_out: true, truthful: true } })})`;
    await door(intake, 'intake_receive', { id });
    const device = (await t`select id from app.sale_device where sale_id = ${id}`)[0]!.id as string;
    await door(intake, 'intake_grade', { device_id: device, condition: 'good', serial: `PP${randomBytes(4).toString('hex').toUpperCase()}`, lock_state: 'none', wipe_method: 'factory_reset', note: 'Scratches on the back' });
    await door(intake, 'imei_check_set', { device_id: device, result: 'clear', note: 'Checked on the national blacklist site' });
    for (const k of ['intake_photo', 'intake_photo', 'id_front']) await t`select app.document_add(${t.json({ kind: k, sale_id: id, ...(k === 'id_front' ? {} : { staff_id: intake, device_id: device }), key: `e2e/${randomBytes(8).toString('hex')}.jpg`, content_type: 'image/jpeg', bytes: 1000, sha256: 'x' })})`;
    await door(admin, 'intake_finish', { id, reason: 'Scratches on the back', final_cents: FINAL, evidence_override: 'Made for the payout test, no camera here' });
    await t`update app.setting set value = 'true' where key = 'device_test_required'`;
    const seller = (await t`select seller_id from app.sale where id = ${id}`)[0]!.seller_id as string, session = randomBytes(32).toString('base64url');
    await t`select app.seller_session_open(${seller}, ${createHash('sha256').update(session).digest('hex')}, 'e2e')`;
    return { id, code: s.code as string, token: s.token as string, seller, session };
  }) as never;
}
const approveId = async (sql: Sql, seller: string) => {
  const fin = await idOf(sql, 'finance'), check = (await sql`select id from app.identity_check where seller_id = ${seller} and status = 'pending'`)[0]!.id as string;
  await sql`select app.door(${fin}, 'aal2', 'staff_do', 'identity_review', ${sql.json({ id: check, approve: true })})`;
};
const payout = async (sql: Sql, id: string) => (await sql`select y.id, y.status, y.amount_cents, y.reference, s.status sale from app.payout y join app.sale s on s.id = y.sale_id where y.sale_id = ${id}`)[0]!;
const mailed = async (sql: Sql, to: string, code: string) => (await sql`select count(*)::int n from app.notification_outbox where to_address = ${to} and code = ${code}`)[0]!.n as number;

test('website: a payout above the limit, from the corrected name to Paid out', async ({ browser, baseURL }) => {
  const sql = db(), email = `e2e-pay-${run}@example.test`, open: BrowserContext[] = [];
  const shot = async (p: Page, name: string) => { if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/pay-${name}.png`, fullPage: true }); };
  const person = async (cookie: string, phone = false) => {
    const c = await browser.newContext({ baseURL, ...(phone ? PHONE : { viewport: { width: 1440, height: 900 } }) }); open.push(c);
    const i = cookie.indexOf('='); await c.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: new URL(baseURL!).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }]);
    const p = await c.newPage(); p.setDefaultTimeout(20_000); await noNotice(p); p.on('dialog', (d) => void d.accept());
    if (!phone) await p.addLocatorHandler(p.getByTestId('whats-new'), async (news) => { await news.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await news.locator('.aknew__ok').click(); });
    return p;
  };
  try {
    const admin = await person(await staffCookie('admin')), sales = await person(await staffCookie('sales')), fin = await person(await staffCookie('finance')); await staffCookie('intake');
    const s = await inspected(sql, email), me = await person(`bb_seller=${s.session}`, true), row = (p: Page) => p.locator('tr', { hasText: s.code });

    // the seller accepts the final offer, then Finance approves the ID: a payout is due
    await me.goto(`/account/sales/${s.id}`);
    await me.locator('#fa-name').fill(TYPO); await me.locator('[name="d_seen"]').check(); await me.getByRole('button', { name: /^Sign and accept \$1,100/ }).click();
    await expect(me.getByTestId('price-change-signed')).toBeVisible();
    await approveId(sql, s.seller);
    await fin.goto('/staff/payouts'); await row(fin).getByRole('button', { name: 'Checked: ready to send' }).click();
    await expect.poll(async () => (await payout(sql, s.id)).status).toBe('ready');

    // the seller corrects the name: the payout starts over and the ID is looked at again
    await me.goto('/account/profile');
    await me.locator('#nm').fill('Avery'); await me.getByRole('button', { name: 'Save my name' }).click();
    await expect(me.locator('#name').getByRole('alert')).toContainText('first and last name'); await expect(me.locator('#nm')).toHaveValue('Avery');
    await me.locator('#nm').fill(NAME); await me.getByRole('button', { name: 'Save my name' }).click();
    await expect(me.locator('#name').getByRole('status')).toContainText('We look at your ID again');
    await shape(me, 'profile'); await axe(me, 'profile'); await shot(me, '01-profile');
    expect((await payout(sql, s.id)).status).toBe('due');
    await approveId(sql, s.seller);

    // Sales see both names and ask for a new signature; the payout waits for it
    await sales.goto(`/staff/sales/${s.id}`);
    await expect(sales.getByText(`${TYPO}, changed`)).toBeVisible();
    await sales.getByText('Ask for a new signature', { exact: true }).click();
    await sales.getByLabel(/^What is wrong with the signed copy/).fill('The last name is misspelled'); await sales.getByRole('button', { name: 'Ask the seller to sign again' }).click();
    await expect(sales.getByTestId('sign-again-open')).toContainText('The last name is misspelled'); await shot(sales, '02-staff-sale');
    await sales.setViewportSize({ width: 375, height: 740 }); expect(await sales.locator('.pc').evaluateAll((cs) => cs.filter((c) => c.getBoundingClientRect().right > innerWidth + 1).length), 'cards past the screen edge').toBe(0); await shot(sales, '02-staff-sale-375');
    expect(await mailed(sql, email, 'bill_of_sale_ready')).toBe(1);
    await fin.goto('/staff/payouts'); await expect(row(fin)).toContainText('The bill of sale is not signed'); await expect(row(fin).getByRole('button')).toHaveCount(0);

    // the private link sends to the account; there the seller signs with the name on the account only
    await me.goto(`/sale/${s.token}`);
    await expect(me.locator('#sign')).toHaveCount(0);
    await me.getByTestId('next-card').getByRole('link', { name: 'Sign in and sign' }).click();
    await expect(me.getByTestId('next-card').getByRole('heading', { name: 'Sign the bill of sale again' })).toBeVisible();
    await shape(me, 'sign again'); await axe(me, 'sign again'); await shot(me, '03-sign-again');
    await expect(me.locator('#a-name')).toHaveValue(NAME);
    await me.getByRole('button', { name: 'Sign again' }).click(); await expect(me.locator('#sign').getByRole('alert')).toContainText('Each of the four declarations is missing');
    for (const k of ['owner', 'not_stolen', 'signed_out', 'truthful']) await me.locator(`#sign [name="d_${k}"]`).check();
    await me.locator('#a-name').fill('Somebody Else'); await me.getByRole('button', { name: 'Sign again' }).click();
    await expect(me.locator('#sign').getByRole('alert')).toContainText('Sign with the name on your account'); await expect(me.locator('#a-name')).toHaveValue('Somebody Else');
    await me.locator('#a-name').fill(NAME); await me.getByRole('button', { name: 'Sign again' }).click();
    await expect(me.locator('#sign')).toHaveCount(0);
    await expect(me.getByTestId('replaced-copy')).toContainText(TYPO); await shot(me, '04-signed-again');
    const old = await me.request.get((await me.getByTestId('replaced-copy').getByRole('link').getAttribute('href'))!);
    expect(old.headers()['content-type']).toBe('application/pdf'); expect((await old.body()).toString('latin1')).toContain('REPLACED');
    expect((await (await me.request.get(`/sale/${s.token}/bill-of-sale`)).body()).toString('latin1')).not.toContain('REPLACED,');

    // Finance prepares, cannot send alone, another person approves, Finance records the bank's reference
    await fin.goto('/staff/payouts'); await row(fin).getByRole('button', { name: 'Checked: ready to send' }).click();
    await expect(row(fin)).toContainText('Needs an Admin who did not prepare it'); await expect(row(fin).getByRole('button')).toHaveCount(0); await shot(fin, '05-waits');
    await admin.goto('/staff/payouts?view=approve'); await row(admin).getByRole('button', { name: 'Approve' }).click();
    await expect.poll(async () => (await payout(sql, s.id)).status).toBe('approved');
    await fin.goto('/staff/payouts'); await row(fin).getByRole('button', { name: 'Mark as sent' }).click();
    await expect(row(fin).getByRole('alert')).toContainText('reference is required'); expect((await payout(sql, s.id)).status).toBe('approved'); await shot(fin, '06-no-reference');
    await row(fin).getByPlaceholder('Bank reference').fill(`CA${run.toUpperCase()}`); await row(fin).getByRole('button', { name: 'Mark as sent' }).click();
    await expect.poll(async () => { const y = await payout(sql, s.id); return [y.status, y.sale, y.amount_cents, y.reference]; }).toEqual(['sent', 'paid_out', FINAL, `CA${run.toUpperCase()}`]);
    expect(await mailed(sql, email, 'payout_sent')).toBe(1);
    await fin.goto('/staff/payouts?view=sent'); await expect(row(fin)).toContainText(`ref CA${run.toUpperCase()}`); await shot(fin, '07-sent');
    await me.goto(`/account/sales/${s.id}`); await expect(me.getByTestId('next-card').getByRole('heading', { name: 'You have been paid $1,100' })).toBeVisible(); await shot(me, '08-paid');
    await sales.goto(`/staff/sales/${s.id}`); await expect(sales.getByRole('button', { name: 'Ask the seller to sign again' })).toHaveCount(0);
  } finally { for (const c of open) await c.close(); await sql.end(); }
});

test('phone app: the same path with the calls the app makes', async ({ request }) => {
  const sql = db(), email = `e2e-app-${run}@example.test`;
  try {
    for (const r of ['admin', 'sales', 'intake', 'finance'] as const) await staffCookie(r);
    const s = await inspected(sql, email), keys: Record<string, string> = {};
    for (const r of ['admin', 'sales', 'finance']) keys[r] = (await sql`select app.phone_key_new(${await idOf(sql, r)}, 'e2e phone') ->> 'token' k`)[0]!.k as string;
    const call = async (who: string, path: string, data?: object, more: Record<string, string> = {}) => {
      const headers = { authorization: `Bearer ${who === 'seller' ? `bbs_${s.session}` : keys[who]}`, ...more }, r = await (data ? request.post(`/api/m/v1${path}`, { headers, data }) : request.get(`/api/m/v1${path}`, { headers }));
      return { status: r.status(), ...(await r.json()) as { ok: boolean; error?: string; data?: any } }; // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    const sale = `/seller/sales/${s.id}`, declares = { owner: true, not_stolen: true, signed_out: true, truthful: true };
    expect((await call('seller', `${sale}/act`, { action: 'final_accept', name: TYPO, declares: { seen: true } })).ok).toBe(true);
    expect((await call('seller', '/seller/name', { name: 'Avery' })).error).toContain('first and last name');
    expect((await call('seller', '/seller/name', { name: NAME })).ok).toBe(true);
    expect((await call('seller', '/seller/profile')).data.name).toBe(NAME);
    await approveId(sql, s.seller);
    const desk = await call('sales', `/staff/sale-desk/${s.id}`);
    expect(desk.data.sale.renamed.old).toBe(TYPO); expect(desk.data.actions.map((a: { name: string }) => a.name)).toContain('sale_sign_again');
    expect((await call('sales', '/staff/desk/act', { name: 'sale_sign_again', hidden: { id: s.id }, values: { reason: 'The last name is misspelled' } })).ok).toBe(true);
    const y = (await payout(sql, s.id)).id as string;
    expect((await call('finance', '/staff/ops/do', { name: 'payout_prepare', values: { id: y } })).error).toContain('bill of sale is not signed');
    const view = (await call('seller', sale)).data;
    expect(view.accept).toBeNull(); expect(view.again.why).toContain('misspelled');
    expect((await call('seller', `${sale}/act`, { action: 'sign_again', name: TYPO, address: ADDRESS, declares })).error).toContain('name on your account');
    const signed = await call('seller', `${sale}/act`, { action: 'sign_again', name: NAME, address: ADDRESS, declares });
    expect(signed.ok).toBe(true); expect(signed.data.sale.again).toBeNull(); expect(signed.data.sale.replaced).toHaveLength(1);
    expect(Object.values((await call('seller', `${sale}/files`)).data.replaced)[0]).toContain('?copy=');

    expect((await call('finance', '/staff/ops/do', { name: 'payout_prepare', values: { id: y } })).ok).toBe(true);
    expect((await call('finance', '/staff/ops/do', { name: 'payout_approve', values: { id: y } })).error).toContain('Admin');
    expect((await call('admin', '/staff/ops/do', { name: 'payout_approve', values: { id: y } })).ok).toBe(true);
    const send = { name: 'payout_send', values: { id: y, reference: `AP${run.toUpperCase()}` } };
    expect((await call('finance', '/staff/ops/do', send)).ok, 'not without the second step').toBe(false);
    expect((await call('finance', '/staff/ops/money/do', send)).status).toBe(403);
    const secret = newSecret(); await sql`select app.money_totp_enroll(${await idOf(sql, 'finance')}, ${secret})`;
    const up = await call('finance', '/staff/elevate', { code: codeAt(secret) }); expect(up.error ?? '', 'the server needs MOBILE_ELEVATE_SECRET').toBe('');
    const head = { 'x-buyback-elevate': up.data.token as string };
    expect((await call('finance', '/staff/ops/money/do', { name: 'payout_send', values: { id: y, reference: '' } }, head)).error).toContain('reference is required');
    expect((await call('finance', '/staff/ops/money/do', send, head)).ok).toBe(true);
    const end = await payout(sql, s.id); expect([end.status, end.sale, end.amount_cents]).toEqual(['sent', 'paid_out', FINAL]);
    expect(await mailed(sql, email, 'payout_sent')).toBe(1);
    expect((await call('seller', sale)).data.now.title).toBe('You have been paid $1,100');
  } finally { await sql.end(); }
});

test('a request whose sale was cancelled takes a new offer, and the lead shows both', async ({ browser, baseURL }) => {
  const sql = db(), email = `e2e-again-${run}@example.test`;
  const c = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  try {
    const cookie = await staffCookie('admin'), i = cookie.indexOf('='), who = await idOf(sql, 'admin');
    await c.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: new URL(baseURL!).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }]);
    const quote = (await sql`select app.quote_make('{"model": "iphone-13", "storage": "128GB", "condition": "good"}') ->> 'quote_id' q`)[0]!.q as string;
    const lead = (await sql`select app.lead_capture(${sql.json({ kind: 'sell', name: 'Robin Example', email, dedupe_key: email, quote_id: quote })}) ->> 'id' l`)[0]!.l as string;
    await sql`select app.door(${who}, 'aal2', 'staff_do', 'offer_create', ${sql.json({ lead_id: lead })})`;
    await sql`update app.sale set status = 'cancelled', created_at = now() - interval '1 day' where lead_id = ${lead}`;
    const p = await c.newPage(); await noNotice(p); p.on('dialog', (d) => void d.accept());
    await p.addLocatorHandler(p.getByTestId('whats-new'), async (news) => { await news.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await news.locator('.aknew__ok').click(); });
    await p.goto(`/staff/leads/${lead}`);
    await expect(p.getByTestId('lead-sale')).toHaveCount(1); await expect(p.getByText('It ended without a purchase')).toBeVisible();
    await p.getByRole('button', { name: 'Make the offer' }).click();
    await expect.poll(async () => (await sql`select status from app.sale where lead_id = ${lead} order by created_at desc`).map((x) => x.status)).toEqual(['requested', 'cancelled']);
    await p.goto(`/staff/leads/${lead}`);
    await expect(p.getByTestId('lead-sale')).toHaveCount(2);
    await expect(p.getByTestId('lead-sale').first()).toContainText('requested'); await expect(p.getByTestId('lead-sale').last()).toContainText('cancelled');
    await expect(p.getByRole('button', { name: 'Make the offer' })).toHaveCount(0);
    for (const width of [1440, 375]) { await p.setViewportSize({ width, height: 800 }); if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/lead-two-offers-${width}.png`, fullPage: true }); }
  } finally { await c.close(); await sql.end(); }
});

test('the spare Admin sign-in page is not there while it is switched off', async ({ request }) => {
  expect((await request.get('/sign-in/local')).status()).toBe(404);
});
