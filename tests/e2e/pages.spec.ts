import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, sellerWithSale, shape, staffCookie } from './helpers.ts';

const PUBLIC = ['/', '/worth/iphone-13', '/devices', '/how-it-works', '/about', '/faq', '/contact', '/business', '/privacy', '/terms', '/cancellation', '/account/sign-in', '/sign-in', '/blog', '/careers',
  '/buy', '/buy/iphone-13', '/compare', '/sell-broken', '/in', '/compare/sell-vs-trade-in/iphone-13', '/shop', '/guides', '/events', '/sell-iphone', '/sell-other-android', '/sell-iphone/toronto', '/sell/iphone-13/clarington', '/offer/iphone-13/in/canada-ontario-toronto', '/in/canada-ontario-toronto', '/fr', '/fr/valeur/iphone-13', '/investor/sign-in', '/notes'];
const STAFF: Record<'admin' | 'sales' | 'intake' | 'finance', string[]> = {
  admin: ['/admin', '/admin/health', '/admin/settings', '/admin/growth', '/admin/growth?view=greetings', '/admin/kpis', '/admin/seo', '/admin/staff-access', '/admin/guides', '/admin/agents'],
  sales: ['/staff', '/staff/sales', '/staff/todos', '/staff/inbox', '/staff/inbox?view=aside', '/staff/guide', '/staff/agents'],
  intake: ['/staff', '/staff/intake', '/staff/todos', '/staff/agents'],
  finance: ['/staff', '/staff/payouts', '/staff/accounting', '/staff/identity', '/staff/todos', '/staff/agents']
};

async function check(page: import('@playwright/test').Page, path: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const res = await page.goto(path);
  expect(res?.status(), path).toBe(200);
  await shape(page, path);
  await axe(page, path);
  expect(errors, `script errors on ${path}`).toEqual([]);
}

test.describe('public pages', () => {
  for (const p of PUBLIC) test(`${p} renders, fits and passes axe`, async ({ page }) => { await noNotice(page); await check(page, p); });
  test('the device list filters as you type and keeps every link in the page the server sends', async ({ page, request }) => {
    const html = await (await request.get('/devices')).text();
    expect(html).toContain('href="/worth/iphone-13"'); expect(html).toContain('href="/worth/iphone-18-pro"');
    await noNotice(page); await page.goto('/devices');
    const list = page.locator('main a[href^="/worth/"]'); await expect.poll(async () => { await page.getByLabel('Find your model').fill('iphone13 mini'); return list.count(); }).toBe(1);
    await page.getByLabel('Find your model').fill('nokia'); await expect(page.getByText('No model matches that.')).toBeVisible();
  });
  test('words typed before a slow phone has loaded the page filter the list too', async ({ page }) => {
    await noNotice(page);
    let go = () => {}; const held = new Promise<void>((r) => { go = r; });
    await page.route('**/_next/static/**/*.js*', async (r) => { await held; await r.continue(); });
    await page.goto('/devices', { waitUntil: 'commit' });
    await page.locator('#find-model').fill('iphone13 mini'); go();
    await expect(page.locator('main a[href^="/worth/"]')).toHaveCount(1);
  });
  test('a missing page is a real 404', async ({ page }) => { expect((await page.goto('/no-such-page'))?.status()).toBe(404); });
});

test.describe('seller account', () => {
  test('the account, a sale and the profile fit and pass axe', async ({ browser }) => {
    const s = await sellerWithSale();
    const ctx = await browser.newContext({ extraHTTPHeaders: { cookie: s.cookie }, ...test.info().project.use });
    const page = await ctx.newPage();
    await noNotice(page);
    for (const p of ['/account', `/account/sales/${s.saleId}`, '/account/profile']) await check(page, p);
    await ctx.close();
  });
  test('the next person on a shared device does not read the chat of the seller before', async ({ browser, baseURL }) => {
    const [name, value] = (await sellerWithSale()).cookie.split('=') as [string, string];
    const ctx = await browser.newContext({ ...test.info().project.use });
    await ctx.addCookies([{ name, value, url: baseURL! }]);
    const page = await ctx.newPage();
    await noNotice(page);
    await page.goto('/faq');
    await page.getByRole('button', { name: 'Chat with us' }).click();
    await page.getByLabel('Your message').fill('Where is my parcel now?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Where is my parcel now?')).toBeVisible();
    const key = await page.evaluate(() => localStorage.getItem('bb_chat'));
    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/account/sign-in');
    expect(await page.evaluate(() => localStorage.getItem('bb_chat'))).toBeNull();
    await page.goto('/faq');
    await page.getByRole('button', { name: 'Chat with us' }).click();
    await expect(page.getByText('Where is my parcel now?')).toHaveCount(0);
    // the old key in hand, signed out: nothing
    expect((await page.request.get(`/api/chat?t=${key}`)).status()).toBe(404);
    await ctx.close();
  });
  test('a deleted account takes its chat key from the device', async ({ browser, baseURL }) => {
    const s = await sellerWithSale(), sql = db();
    await sql`update app.sale set status = 'declined' where id = ${s.saleId}`; await sql.end();
    const [name, value] = s.cookie.split('=') as [string, string];
    const ctx = await browser.newContext({ ...test.info().project.use });
    await ctx.addCookies([{ name, value, url: baseURL! }]);
    const page = await ctx.newPage();
    await noNotice(page);
    page.on('dialog', (d) => void d.accept());
    await page.goto('/account/profile');
    await page.evaluate(() => localStorage.setItem('bb_chat', 'a'.repeat(64)));
    await page.locator('#del').fill('delete');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.waitForURL('**/?account=deleted');
    expect(await page.evaluate(() => localStorage.getItem('bb_chat'))).toBeNull();
    await ctx.close();
  });
});

for (const role of ['admin', 'sales', 'intake', 'finance'] as const) {
  test.describe(`${role} portal`, () => {
    test(`every ${role} page fits and passes axe`, async ({ browser }) => {
      const cookie = await staffCookie(role);
      const ctx = await browser.newContext({ extraHTTPHeaders: { cookie }, ...test.info().project.use });
      const page = await ctx.newPage();
      await noNotice(page);
      await newsRead(role); // the pop-up opens once per person and release and would cover the page
      for (const p of STAFF[role]) { await check(page, p); }
      await ctx.close();
    });
  });
}
