import { expect, test, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// almash REQ-112: find, filter and sort above a staff list, the sort kept for the person, and late work on Today equal to the list it opens.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
async function as(page: Page, role: 'admin' | 'sales' | 'intake' | 'finance') { await noNotice(page); await page.context().addCookies([cookie(await staffCookie(role))]); await newsRead(role); }
test.beforeAll(async () => {
  const sql = db();
  try {
    await sql`insert into app.lead (name, email, kind, device, source, status, created_at) select 'Listed Person ' || lpad(n::text, 2, '0'), 'listed' || n || '@example.test', case when n % 3 = 0 then 'contact' else 'sell' end, '{"model_name":"iPhone 13"}', 'website', 'new', now() - n * interval '1 hour'
      from generate_series(1, 70) n where not exists (select 1 from app.lead where email = 'listed1@example.test')`;
    const s = await sql`insert into app.sale (code, title, offer_cents, status, label_sent_at, contact) select app.sale_code(), 'iPhone 13 late', 30500, 'label_sent', now() - interval '12 days', '{"name":"Robin Example"}' from generate_series(1, 2) where not exists (select 1 from app.sale where title = 'iPhone 13 late') returning id`;
    for (const x of s) await sql`insert into app.payout (sale_id, amount_cents, due_at) values (${x.id}, 30500, now() - interval '3 days')`;
  } finally { await sql.end(); }
});

test('a list is searched, filtered and sorted, and the sort is there on the next visit', async ({ page }) => {
  await as(page, 'sales');
  await page.goto('/staff/leads?scope=open');
  const list = page.locator('[data-list="leads"]'), rows = list.locator('tbody > tr:visible'), n = list.getByTestId('list-count');
  await expect(rows).toHaveCount(50);
  await list.getByTestId('list-more').click();
  expect(await rows.count()).toBeGreaterThan(60);
  await list.getByTestId('list-find').fill('person 07');
  await expect(rows).toHaveCount(1); await expect(rows).toContainText('Listed Person 07'); await expect(n).toContainText('1 of');
  await list.getByTestId('list-find').fill('nobody at all'); await expect(n).toContainText('Nothing matches');
  await list.getByTestId('list-clear').click();
  const type = list.getByTestId('list-filter').filter({ has: page.locator('option', { hasText: 'Type: all' }) });
  await type.selectOption({ label: await type.locator('option', { hasText: /^Message \(/ }).innerText() });
  await expect(rows.filter({ hasNotText: 'Message' })).toHaveCount(0);
  await axe(page, 'a filtered list'); await shape(page, 'a filtered list');
  await list.getByTestId('list-clear').click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/list-sort'));
  await list.getByTestId('list-sort').selectOption('oldest'); expect((await saved).status()).toBe(204);
  await page.reload();
  await expect(list.getByTestId('list-sort')).toHaveValue('oldest');
});

test('Today says what is late, and each number is the list it opens', async ({ page }) => {
  for (const [role, title, href] of [['intake', 'Late to arrive', '/staff/sales?view=late'], ['finance', 'Payouts late', '/staff/payouts?view=late']] as const) {
    await page.context().clearCookies(); await as(page, role);
    await page.goto('/staff');
    const tile = page.locator('.today-tile').filter({ hasText: title }), said = Number(await tile.locator('.today-tile__value').innerText());
    expect(said).toBeGreaterThanOrEqual(2);
    await expect(page.locator('.today-tile').filter({ hasText: role === 'intake' ? 'Payouts late' : 'Late to arrive' })).toHaveCount(0);
    await axe(page, `Today for ${role}`); await shape(page, `Today for ${role}`);
    await tile.click(); await expect(page).toHaveURL((u) => u.pathname + u.search === href);
    await expect(page.locator('.ptable tbody > tr')).toHaveCount(said);
  }
});

test('only a signed-in person keeps a sort', async ({ request, baseURL }) => {
  const send = (sort: string) => request.post(`${baseURL}/api/list-sort`, { data: { list: 'leads', sort }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect((await send('az')).status()).toBe(401); expect((await send('best')).status()).toBe(400);
});
