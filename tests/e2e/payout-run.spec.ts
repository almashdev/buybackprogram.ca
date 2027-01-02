import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, sellerWithSale, shape, staffCookie } from './helpers';

// Partner statements and the payout run (0184) at 375 and 1440 with axe: Finance checks a statement, an Admin approves it, the partner
// reads it by the private link; then one run with that partner in it is prepared, approved by the other person, paid and done.
// SHOTS_DIR=<folder> also saves a picture of each screen.
test.setTimeout(240_000);
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
const sql = db();
const closeRuns = () => sql`update app.payout_run set status = 'done', done_at = now() where status <> 'done'`;
test.afterAll(async () => { await closeRuns(); await sql.end(); });

test('a partner statement is checked, approved and paid with the payout run by two people', async ({ browser }, info) => {
  const wide = info.project.name.includes('1440'), size = wide ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  const tag = `${wide ? 'w' : 'p'}${Date.now().toString(36)}`, name = `Example Repair ${tag}`, mail = `${tag}@partner.example.test`;
  const open = async (c?: string): Promise<{ ctx: BrowserContext; page: Page }> => { const ctx = await browser.newContext(size), page = await ctx.newPage(); if (c) await ctx.addCookies([cookie(c)]); await noNotice(page); page.on('dialog', (d) => void d.accept()); return { ctx, page }; };
  const fin = await open(await staffCookie('finance')), adm = await open(await staffCookie('admin')), partner = await open();
  await newsRead('finance'); await newsRead('admin');
  const seen = async (page: Page, what: string) => { await axe(page, what); await shape(page, what); if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${info.project.name}-${what.replace(/\W+/g, '-')}.png`, fullPage: true }); };

  await closeRuns();
  const id = (await sql`insert into app.partner (name, slug, contact_email) values (${name}, ${tag}, ${mail}) returning id`)[0]!.id as string;
  for (const cents of [4000, 2550]) { const s = await sellerWithSale(); await sql`insert into app.partner_earning (partner_id, sale_id, cents, earned_at) values (${id}, ${s.saleId}, ${cents}, date_trunc('month', now() at time zone 'America/Toronto') - interval '12 days')`; }
  const token = (await sql`select token from app.partner where id = ${id}`)[0]!.token as string;

  // Finance: draft, correct, check
  await fin.page.goto('/staff/partner-statements');
  await fin.page.getByRole('button', { name: 'Draft what is missing' }).click();
  await expect(fin.page.getByRole('link', { name })).toBeVisible();
  await seen(fin.page, 'the statements');
  await fin.page.getByRole('link', { name }).click();
  await expect(fin.page.getByRole('heading', { level: 1 })).toContainText(name);
  await fin.page.getByLabel('Amount, $').fill('5,50');
  await fin.page.getByLabel('What it corrects (the partner reads it)').fill('A case was counted twice');
  await fin.page.getByRole('button', { name: 'Add the correction' }).click();
  await expect(fin.page.getByText('Correction: A case was counted twice')).toBeVisible();
  await seen(fin.page, 'a draft statement');
  await fin.page.getByRole('button', { name: 'Checked: $60.00 is right' }).click();
  await expect(fin.page.getByText('It waits for an Admin.')).toBeVisible();
  const at = new URL(fin.page.url()).pathname;
  expect((await partner.page.goto(`/partner/${token}`))?.status()).toBe(200);
  await expect(partner.page.getByText('Your statements')).toHaveCount(0);
  // an Admin who did not check it
  await adm.page.goto(at);
  await adm.page.getByRole('button', { name: 'Approve it' }).click();
  await expect(adm.page.locator('.pg').getByText('To pay', { exact: true })).toBeVisible();
  await seen(adm.page, 'an approved statement');
  // the partner
  await partner.page.reload();
  await partner.page.locator('summary').filter({ hasText: 'To pay: $60.00.' }).click();
  await expect(partner.page.getByText('Correction: A case was counted twice')).toBeVisible();
  await seen(partner.page, 'the page of the partner');
  const pdf = await partner.page.request.get((await partner.page.getByRole('link', { name: /statement \(PDF\)/ }).getAttribute('href'))!);
  expect([pdf.status(), pdf.headers()['content-type'], (await pdf.body()).subarray(0, 4).toString()]).toEqual([200, 'application/pdf', '%PDF']);
  expect((await partner.page.request.get(`/partner/${'0'.repeat(64)}/statement/2026-12/pdf`)).status()).toBe(404);

  // the run
  await fin.page.goto('/staff/payout-run');
  await seen(fin.page, 'no run yet');
  await fin.page.getByRole('button', { name: 'Start a run now' }).click();
  await expect(fin.page.getByRole('link', { name })).toBeVisible();
  // only this partner and what is blocked stay in: the other rows are of other tests
  await sql`update app.payout_run_row set state = 'out', why = 'Left out by the test', by_id = (select id from app.staff where role = 'finance' limit 1) where state = 'in' and who <> ${name} and run_id = (select id from app.payout_run where status <> 'done')`;
  await fin.page.reload();
  await seen(fin.page, 'a run to check');
  await fin.page.getByRole('button', { name: 'Checked: send on $60.00' }).click();
  await expect(fin.page.getByText(/^You prepared it/)).toBeVisible();
  await expect(fin.page.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await adm.page.goto('/staff/payout-run');
  await seen(adm.page, 'a run to approve');
  await adm.page.getByRole('button', { name: 'Approve $60.00' }).click();
  await expect(adm.page.locator('.pg').getByText('To pay', { exact: true })).toBeVisible();
  await fin.page.reload();
  const row = fin.page.getByRole('row').filter({ hasText: name });
  await row.getByLabel('Payment reference').fill('CA-E2E-1');
  await seen(fin.page, 'a run to pay');
  await row.getByRole('button', { name: 'Paid' }).click();
  await expect.poll(async () => (await sql`select paid_ref from app.partner_statement where partner_id = ${id}`)[0]!.paid_ref).toBe('CA-E2E-1');
  await fin.page.goto('/staff/payout-run');
  await fin.page.getByRole('link', { name: /^Week of/ }).first().click();
  await expect(fin.page.getByText('Every payment is made.')).toBeVisible();
  await seen(fin.page, 'a run that is done');
  expect((await sql`select sum(cents)::int n from app.partner_earning where partner_id = ${id} and paid_ref = 'CA-E2E-1'`)[0]!.n).toBe(6550);
  await partner.page.reload();
  await expect(partner.page.getByText(/^Paid \$60\.00 on/)).toBeVisible();
  for (const x of [fin, adm, partner]) await x.ctx.close();
});
