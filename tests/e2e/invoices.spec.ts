import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';
import type { Page } from '@playwright/test';

// Invoices (0177) at 375 and 1440 with axe: Finance writes, sends, records a payment, undoes it, changes and voids; the buyer
// reads it by the private link with no sign-in; Sales see only what is tied to their own lead.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
const sql = db();
const set = (key: string, value: string) => sql`update app.setting set value = ${sql.json(value)} where key = ${key}`;
test.afterAll(async () => { await set('invoice_hst_number', ''); await set('invoice_etransfer_email', ''); await sql.end(); });
const enter = async (page: Page, role: 'sales' | 'finance', path: string) => { await noNotice(page); await page.context().addCookies([cookie(await staffCookie(role))]); await newsRead(role); return page.goto(path); };
const fine = async (page: Page, what: string) => { await axe(page, what); await shape(page, what); };
test('Finance writes, sends, records a payment on and voids an invoice; the buyer opens it without sign-in', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const tag = `inv${page.viewportSize()!.width}${Date.now().toString(36)}`, mail = `${tag}@example.test`;
  const lead = (await sql`insert into app.lead (kind, name, email) values ('buy', ${`Robin ${tag}`}, ${mail}) returning id`)[0]!.id as string;
  await set('invoice_hst_number', ''); await set('invoice_etransfer_email', 'pay@example.test');
  page.on('dialog', (d) => void d.accept());
  await enter(page, 'finance', '/staff/invoices/new');
  const save = page.getByRole('button', { name: 'Save the draft' });
  await expect(save).toBeDisabled();
  await expect(page.getByText('Still needed: a name or a company, one line with a price.')).toBeVisible();
  await page.getByLabel('Find a lead or a partner (optional)').fill(tag);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByLabel('People found').getByRole('button').first().click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(mail);
  await page.getByLabel('For', { exact: true }).fill('Refurbished phones');
  await page.getByLabel('Quantity').fill('2');
  await page.getByLabel('Price each, $').fill('1,250.50');
  await expect(page.getByTestId('invoice-total')).toHaveText('$2,826.13'); // 2,501.00 and 13% of it, 325.13
  await fine(page, 'a new invoice');
  await save.click();
  await page.waitForURL(/\/staff\/invoices\/[0-9a-f-]{36}$/);
  const at = new URL(page.url()).pathname, id = at.split('/').pop()!;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Invoice, draft');

  // HST is never charged without the number; once it is there, the same button sends
  const send = page.getByRole('button', { name: `Email it to ${mail}` });
  await send.click();
  await expect(page.getByRole('alert').filter({ hasText: 'GST/HST number is not in Settings yet' })).toBeVisible();
  await set('invoice_hst_number', '123456789 RT0001');
  await page.reload();
  await send.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Invoice INV-\d+$/);
  const number = (await page.getByRole('heading', { level: 1 }).innerText()).replace('Invoice ', '');
  await fine(page, 'a sent invoice');
  const link = (await page.getByRole('link', { name: 'Open the private page' }).getAttribute('href'))!;

  const ctx = await browser.newContext({ viewport: page.viewportSize()! }), buyer = await ctx.newPage();
  await noNotice(buyer);
  const res = await buyer.goto(link);
  expect(res?.status()).toBe(200);
  expect(res?.headers()['x-robots-tag']).toContain('noindex');
  await expect(buyer.getByRole('heading', { level: 1 })).toHaveText(`Invoice ${number}`);
  await expect(buyer.getByText('pay@example.test')).toBeVisible();
  await expect(buyer.getByText('123456789 RT0001')).toBeVisible();
  // the page holds this invoice and its PDF, no way to the rest of the site and no pay button that does nothing
  expect(await buyer.locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href')))).toEqual([`${link}/pdf`]);
  await expect(buyer.getByRole('button', { name: /pay/i })).toHaveCount(0);
  await fine(buyer, 'the invoice of a buyer');
  const pdf = await buyer.request.get(`${link}/pdf`);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  expect((await buyer.request.get(`/invoice/${'a'.repeat(64)}`)).status()).toBe(404);
  expect((await buyer.request.get(`${at}/pdf`)).status()).toBe(404);

  // too much is refused and what was typed stays; then a part, and the undo keeps it in sight
  const amount = page.getByLabel(/^Amount that arrived/);
  await amount.fill('9,000');
  await page.getByLabel('Bank reference (optional)').fill('REF-77');
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'more than the $2,826.13 still owed' })).toBeVisible();
  await expect(amount).toHaveValue('9000'); // the site writes an amount without its comma
  await expect(page.getByLabel('Bank reference (optional)')).toHaveValue('REF-77');
  await amount.fill('826.13');
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(page.getByText('partly paid').first()).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText('$2,000.00')).toBeVisible();
  await expect(page.getByText('Interac e-Transfer, REF-77')).toBeVisible();
  await page.getByText('Undo', { exact: true }).click();
  await page.getByLabel('Why', { exact: true }).first().fill('Typed on the wrong invoice');
  await page.getByRole('button', { name: 'Undo this payment' }).click();
  await expect(page.getByText(/Undone .*Typed on the wrong invoice/).first()).toBeVisible();

  // a change is a new version: the buyer keeps the first until it is sent
  await page.getByRole('link', { name: 'Change it' }).click();
  await page.getByLabel('Price each, $').fill('1000');
  await page.getByRole('button', { name: 'Save the changes' }).click();
  await expect(page.getByRole('heading', { name: 'Version 2 waits to be sent' })).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText('$2,826.13').first()).toBeVisible();
  await page.getByRole('button', { name: `Email it to ${mail}` }).click();
  await expect(page.getByRole('link', { name: 'Version 1' })).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText('$2,260.00').first()).toBeVisible();
  await page.getByRole('link', { name: 'Version 1' }).click();
  await expect(page.getByTestId('invoice-paper')).toContainText('$2,826.13');
  await page.goto(at);

  await page.getByText('Void it', { exact: true }).click();
  await page.locator('#iv-why').fill('The order was cancelled');
  await page.getByRole('button', { name: 'Void this invoice' }).click();
  await expect(page.getByText('This invoice is cancelled. There is nothing to pay.')).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText('There is nothing to pay.')).toBeVisible();
  await expect(buyer.getByText('pay@example.test')).toHaveCount(0);
  await page.goto(`/staff/invoices?view=void&q=${tag}`);
  await expect(page.getByRole('link', { name: number })).toBeVisible();
  await fine(page, 'the list of invoices');

  // Sales: not theirs, then theirs, and never a button that writes
  const sales = await (await browser.newContext({ viewport: page.viewportSize()! })).newPage();
  expect((await enter(sales, 'sales', at))?.status()).toBe(404);
  await sql`update app.lead set owner_id = (select id from app.staff where email like 'e2e-sales-%' order by created_at desc limit 1) where id = ${lead}`;
  await sales.goto(at);
  await expect(sales.getByRole('heading', { level: 1 })).toHaveText(`Invoice ${number}`);
  await expect(sales.getByRole('button', { name: /Void|Record|Email it/ })).toHaveCount(0);
  await fine(sales, 'an invoice as Sales see it');
  await sales.goto(`/staff/leads/${lead}`);
  await expect(sales.getByRole('link', { name: number })).toBeVisible();
  expect((await sql`select count(*)::int n from app.invoice where id = ${id} and status = 'void'`)[0]!.n).toBe(1);
});
