import { expect, test, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// The partner terms (0186) at 375 and 1440 with axe: an Admin approves the draft, the partner signs on the private page and opens the
// PDF, Finance reads why money waits, and the partner ends the partnership.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
const sql = db();
test.describe.configure({ mode: 'serial' });
const enter = async (page: Page, role: 'admin' | 'finance', path: string) => { await noNotice(page); await page.context().addCookies([cookie(await staffCookie(role))]); await newsRead(role); return page.goto(path); };
const fine = async (page: Page, what: string) => { await axe(page, what); await shape(page, what); };
const draft = () => sql`update app.legal_text set status = 'draft', approved_at = null, approved_by = null, sign_by = null where code = 'partner_terms'`;
test.beforeAll(async () => { await draft(); });
test.afterAll(async () => { await draft(); await sql.end(); });

test('an Admin approves, a partner signs, Finance sees what waits, the partner ends it', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const tag = `pt${page.viewportSize()!.width}${Date.now().toString(36)}`, size = page.viewportSize()!;
  await draft();
  await enter(page, 'admin', '/admin/settings#partner-terms');
  page.on('dialog', (d) => void d.accept());
  await expect(page.getByText('draft, waits for the lawyer').first()).toBeVisible();
  await fine(page, 'settings with the partner terms');
  await page.getByRole('button', { name: /^Approve version \d+$/ }).click();
  await expect(page.getByText(/approved, sign by/i)).toBeVisible();

  const [p] = await sql`insert into app.partner (name, slug, contact_email, commission_cents) values (${`Corner Shop ${tag}`}, ${tag}, ${`${tag}@example.test`}, 1000) returning id, token`;
  const [s] = await sql`insert into app.sale (code, title, status, contact, offer_cents) values (app.sale_code(), 'iPhone 13', 'closed', '{"name":"Lee Example"}', 10000) returning id`;
  await sql`insert into app.partner_earning (partner_id, sale_id, cents) values (${p!.id}, ${s!.id}, 1550)`;
  const money = await browser.newContext({ viewport: size }), fin = await money.newPage();
  await enter(fin, 'finance', '/staff/payouts');
  await expect(fin.getByRole('row').filter({ hasText: tag })).toContainText('$15.50: The partner has not signed the partner program terms');
  await fine(fin, 'payouts with partners');

  const ctx = await browser.newContext({ viewport: size }), me = await ctx.newPage();
  await noNotice(me);
  me.on('dialog', (d) => void d.accept());
  await me.goto(`/partner/${p!.token}`);
  await expect(me.getByText('$15.50 waits for your signature.')).toBeVisible();
  await fine(me, 'the partner page with terms to sign');
  await me.getByLabel(/^Full legal name/).fill('Lee Example');
  await me.getByRole('button', { name: 'Sign the terms' }).click();
  await expect(me.getByRole('alert').filter({ hasText: 'Your role at the business is missing.' })).toBeVisible();
  await expect(me.getByLabel(/^Full legal name/)).toHaveValue('Lee Example');
  await me.getByLabel(/^Your role/).fill('Owner');
  await me.getByRole('checkbox').check();
  await me.getByRole('button', { name: 'Sign the terms' }).click();
  await expect(me.getByText(/^Version \d+, signed by Lee Example on/)).toBeVisible();
  const pdf = await me.request.get((await me.getByRole('link', { name: /^Download version/ }).getAttribute('href'))!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await fine(me, 'the partner page, signed');
  await fin.reload();
  await expect(fin.getByRole('row').filter({ hasText: tag })).not.toContainText('has not signed');

  await me.getByText('End the partnership', { exact: true }).click();
  await me.getByRole('button', { name: 'End it' }).click();
  await expect(me.getByText(/This partnership ends\. The last day is/)).toBeVisible();
  await page.goto(`/admin/growth?on=${p!.id}`);
  const row = page.getByRole('row').filter({ hasText: tag });
  await expect(row).toContainText('Last day');
  await expect(row.getByRole('link', { name: 'Signed copy' })).toBeVisible();
  await fine(page, 'growth with partners');
  await row.getByRole('button', { name: 'Keep it' }).click();
  await expect(row.getByRole('button', { name: 'End it' })).toBeVisible();
  await money.close(); await ctx.close();
});
