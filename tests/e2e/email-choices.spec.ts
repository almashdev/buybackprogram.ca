import { expect, test, type Page } from '@playwright/test';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { axe, db, newsRead, noNotice, sellerWithSale, shape, staffCookie } from './helpers';

// Each person's own choices of emails and texts (0181): on the seller's account, from the signed link with no sign-in, for
// staff and for an investor. What must come has no switch, and a change is there on every one of these pages.
const put = (page: Page, baseURL: string, c: string) => { const i = c.indexOf('='); return page.context().addCookies([{ name: c.slice(0, i), value: c.slice(i + 1), domain: new URL(baseURL).hostname, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' as const }]); };
const SHOTS = process.env.E2E_SHOTS;
const look = async (page: Page, name: string) => { await shape(page, name); await axe(page, name); if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true }); };

test('a seller switches reminders off in the account, and the link in an email shows and changes the same', async ({ page, baseURL }) => {
  const s = await sellerWithSale(), sql = db();
  const email = (await sql`select contact ->> 'email' e from app.sale where id = ${s.saleId}`)[0]!.e as string;
  await noNotice(page); await put(page, baseURL!, s.cookie);
  await page.goto('/account/emails');
  await expect(page.getByText('Payouts, invoices and receipts')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Payouts/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Reminders, email' }).uncheck();
  await page.getByRole('button', { name: 'Save my choices' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await look(page, 'seller');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Reminders, email' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Reminders, text' })).toBeChecked();
  // the link at the foot of an email, in a browser that is not signed in
  await page.context().clearCookies();
  const sig = createHmac('sha256', process.env.UNSUBSCRIBE_SECRET || process.env.SESSION_SECRET || 'dev').update(email.toLowerCase()).digest('base64url').slice(0, 32);
  await page.goto(`/email-choices/${Buffer.from(email).toString('base64url')}.${sig}`);
  await expect(page.getByRole('checkbox', { name: 'Reminders, email' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Reminders, email' }).check();
  await page.getByRole('button', { name: /Save/ }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await look(page, 'link');
  expect((await sql`select count(*)::int n from app.mail_off where address = ${email}`)[0]!.n).toBe(0);
  expect((await page.goto('/email-choices/bad.token'))!.status()).toBe(404);
  await sql.end();
});

test('staff choose their digests, an Admin sees what people may switch off', async ({ page, baseURL }) => {
  await noNotice(page); await put(page, baseURL!, await staffCookie('sales')); await newsRead('sales');
  await page.goto('/staff/account');
  await page.getByRole('checkbox', { name: 'Evening digest, email' }).uncheck();
  await page.getByRole('button', { name: 'Save my choices' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await look(page, 'staff');
  await page.context().clearCookies(); await put(page, baseURL!, await staffCookie('admin')); await newsRead('admin');
  await page.goto('/admin/settings');
  await expect(page.getByText('What people may switch off')).toBeVisible();
  if (SHOTS) await page.locator('.pcard, section', { has: page.getByRole('heading', { name: 'What people may switch off' }) }).last().screenshot({ path: `${SHOTS}/admin-${page.viewportSize()!.width}.png` });
});

test('an investor keeps or stops the email about new documents', async ({ page, baseURL }) => {
  const sql = db(), raw = randomBytes(32).toString('base64url'), tag = randomBytes(4).toString('hex');
  const id = (await sql`insert into app.investor (name, email) values ('Ivy Example', ${`e2e-investor-${tag}@example.test`}) returning id`)[0]!.id as string;
  await sql`insert into app.investor_session (investor_id, token_sha256, expires_at) values (${id}, ${createHash('sha256').update(raw).digest('hex')}, now() + interval '1 day')`;
  await sql.end();
  await noNotice(page);
  await put(page, baseURL!, `buyback-investor=${raw}`);
  await page.goto('/investor/emails');
  await page.getByRole('checkbox', { name: 'New documents, email' }).uncheck();
  await page.getByRole('button', { name: 'Save my choices' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await look(page, 'investor');
});
