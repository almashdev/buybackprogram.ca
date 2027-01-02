import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// 0174: a buyer asks to hear about new devices, and a drop-off goes in a calendar.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
/** Some settings for one test, put back afterwards. */
async function withSettings(values: Record<string, string>, run: (sql: ReturnType<typeof db>) => Promise<void>) {
  const sql = db(), keys = Object.keys(values), old = await sql<{ key: string; value: string }[]>`select key, value::text from app.setting where key in ${sql(keys)}`;
  const set = async (key: string, json: string) => { await sql`update app.setting set value = (${json}::text)::jsonb where key = ${key}`; };
  try { for (const k of keys) await set(k, JSON.stringify(values[k])); await run(sql); } finally { for (const o of old) await set(o.key, o.value); await sql.end(); }
}

test('a buyer signs up in the shop, starts the emails with the button in our email, and stops them', async ({ page }) => {
  const w = page.viewportSize()!.width, email = `e2e-news-${w}-${Date.now()}@example.test`;
  await withSettings({ company_address: '1 Example Street, Toronto' }, async (sql) => {
    await noNotice(page); await page.goto('/shop');
    const box = page.locator('#shop-news');
    await box.scrollIntoViewIfNeeded();
    // the form says what is missing and keeps what was typed
    await expect(async () => { await box.getByLabel('Email address').fill(email); await box.getByRole('button', { name: 'Email me what is new' }).click(); await expect(box.getByRole('alert')).toHaveText('Tick the box so we may email you.', { timeout: 1000 }); }).toPass();
    await expect(box.getByLabel('Email address')).toHaveValue(email);
    await box.getByLabel('iPhone').check(); await expect(box.getByLabel('Every kind')).not.toBeChecked();
    await box.getByLabel(/^Email me when new devices are in the shop/).check();
    await axe(page, 'the shop with the form'); await shape(page, 'the shop with the form');
    await box.screenshot({ path: `test-results/shop-news-${w}.png` });
    await box.getByRole('button', { name: 'Email me what is new' }).click();
    await expect(box.getByRole('status')).toBeVisible();
    const row = async () => (await sql`select token, kinds, confirmed_at, ended_at, end_reason, consent_text from app.shop_news where email = ${email}`)[0]!;
    const r = await row();
    expect(r.kinds).toEqual(['iphone']); expect(r.confirmed_at).toBeNull(); expect(r.consent_text).toContain('At most one email a day');
    expect((await sql`select count(*)::int n from app.notification_outbox where to_address = ${email} and code = 'shop_news_confirm'`)[0]!.n).toBe(1);
    await page.goto(`/shop-news/${r.token}`);
    expect((await row()).confirmed_at, 'opening the link starts nothing').toBeNull();
    await axe(page, 'start the emails'); await shape(page, 'start the emails');
    await page.screenshot({ path: `test-results/shop-news-start-${w}.png` });
    await page.getByRole('button', { name: 'Start my emails' }).click();
    await expect(page.getByRole('heading', { name: 'You are on the list' })).toBeVisible();
    expect((await row()).confirmed_at).not.toBeNull();
    // somebody asks for other kinds with this address: the stop button is still there
    await sql`update app.shop_news set asked_kinds = '{ipad}' where email = ${email}`;
    await page.goto(`/shop-news/${r.token}`);
    await page.getByRole('button', { name: 'Stop all these emails' }).click();
    await expect(page.getByRole('heading', { name: 'These emails are off' })).toBeVisible();
    expect((await row()).end_reason).toBe('stopped');
  });
});

test('the shop asks nobody while our mailing address is not set', async ({ page }) => {
  await withSettings({ company_address: '' }, async () => { await noNotice(page); await page.goto('/shop'); await expect(page.locator('h1')).toBeVisible(); await expect(page.locator('#shop-news')).toHaveCount(0); });
});

test('a seller opens the .ics of a drop-off, and staff read their own calendar', async ({ page, request }) => {
  const w = page.viewportSize()!.width, email = `e2e-ics-${w}-${Date.now()}@example.test`;
  await withSettings({ dropoff_address_text: '1 Example Street, Toronto' }, async (sql) => {
    const seller = (await sql`insert into app.seller (email, name) values (${email}, 'Robin Example') returning id`)[0]!.id as string;
    const s = (await sql`insert into app.sale (code, title, offer_cents, status, route, seller_id, expires_at, offered_at, accepted_at, contact) values (app.sale_code(), 'iPhone 13', 30500, 'accepted', 'dropoff', ${seller}, now() + interval '5 days', now(), now(), ${sql.json({ name: 'Robin Example', email })}) returning id, token, code`)[0]!;
    await sql`insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) values (${s.id}, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Robin Example', '{}')`;
    await page.context().addCookies([cookie(await staffCookie('intake'))]); await newsRead('intake');
    await sql`update app.sale set status = 'dropoff_booked', dropoff_at = date_trunc('hour', now()) + interval '26 hours' where id = ${s.id}`;
    // the sale page of the seller: the link is there and gives the file
    await noNotice(page); await page.goto(`/sale/${s.token}`);
    const link = page.getByRole('link', { name: 'Add to my calendar' });
    await expect(link).toHaveAttribute('href', `/calendar/sale/${s.token}`);
    await page.screenshot({ path: `test-results/calendar-sale-${w}.png`, fullPage: true });
    const own = await request.get(`/calendar/sale/${s.token}`), ics = await own.text();
    expect(own.headers()['content-type']).toContain('text/calendar');
    expect(ics).toContain(`UID:dropoff-${s.id}@buybackprogram.ca`); expect(ics).toContain('SEQUENCE:0'); expect(ics).toContain('SUMMARY:Drop off iPhone 13');
    // staff: make an address on Today, read it, make a new one, and the old one is gone
    const feed = async () => (await sql`select c.token from app.staff_calendar c order by made_at desc limit 1`)[0]?.token as string;
    await page.goto('/staff');
    await page.getByText('See every booked drop-off in your own calendar').click();
    page.on('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Make my address' }).click();
    await expect(page.getByRole('link', { name: 'Add it to the calendar of this iPhone or Mac' })).toBeVisible();
    await axe(page, 'Today with the calendar address'); await shape(page, 'Today with the calendar address');
    await page.getByText('See every booked drop-off in your own calendar').scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/calendar-staff-${w}.png` });
    const first = await feed(), r = await request.get(`/calendar/staff/${first}.ics`), text = await r.text();
    expect(r.status()).toBe(200); expect(text).toContain(`Drop-off ${s.code}`); expect(text).not.toContain('Robin'); expect(text).not.toContain('$'); expect(text).not.toContain(email);
    await page.getByRole('button', { name: 'Make a new address' }).click();
    await expect.poll(feed).not.toBe(first);
    expect((await request.get(`/calendar/staff/${first}.ics`)).status()).toBe(404);
  });
});
