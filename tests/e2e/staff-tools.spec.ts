import { samplePdf } from '@almash/kit/sign-docs/sample';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { db, newsRead, noNotice, sellerWithSale, staffCookie } from './helpers';

// Every shared staff tool, used by a person of each role that has it (platform REQ-046). Only what no other test shows:
// documents.spec.ts has Sales. The inbox for every channel, the caller pop-up, town hall and interviews live in the Almash
// hub; here a person answers the chat and reads the call scripts on a lead.
type Role = Parameters<typeof staffCookie>[0];
const sql = db(), tag = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
test.afterAll(() => sql.end());
const open = async (browser: Browser, baseURL: string, cookie?: string): Promise<Page> => {
  const ctx = await browser.newContext({ ...test.info().project.use });
  if (cookie) { const i = cookie.indexOf('='); await ctx.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: new URL(baseURL).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]); }
  const page = await ctx.newPage(); await noNotice(page); page.on('dialog', (d) => void d.accept());
  return page;
};
const staff = async (browser: Browser, baseURL: string, role: Role) => { const cookie = await staffCookie(role); await newsRead(role); return open(browser, baseURL, cookie); };
const staffId = async (role: Role) => (await sql`select id from app.staff where email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.id as string;

test('leads: the hottest stands first, Sales claims it and reads a call script, Intake and Finance are kept out', async ({ browser, baseURL }) => {
  const t = tag(), hot = `Hot ${t}`, cold = `Cold ${t}`;
  // the cold one is newer, so a list by date would have it first
  const id = (await sql`insert into app.lead (name, email, phone, kind, source, brand_id, intent_score, intent_level, created_at) values (${hot}, ${`hot-${t}@example.test`}, '+15550100142', 'sell', 'website', 'buyback', 90, 'hot', now() - interval '2 hours') returning id`)[0]!.id as string;
  await sql`insert into app.lead (name, email, kind, source, brand_id, intent_score, intent_level) values (${cold}, ${`cold-${t}@example.test`}, 'contact', 'website', 'buyback', 5, 'cold')`;
  for (const role of ['intake', 'finance'] as const) { const p = await staff(browser, baseURL!, role); await p.goto('/staff/leads'); await expect(p, role).toHaveURL(/\/staff$/); await p.context().close(); }
  for (const role of ['admin', 'sales'] as const) {
    const p = await staff(browser, baseURL!, role);
    await sql`delete from app.list_sort where person like ${`%${await staffId(role)}`}`; // lists.spec.ts has the same person keep "Oldest first"
    await p.goto('/staff/leads?scope=pool');
    const rows = p.getByRole('region', { name: 'Leads' }).getByRole('row');
    await expect(rows.filter({ hasText: hot })).toContainText('hot 90');
    const all = await rows.allInnerTexts();
    expect(all.findIndex((x) => x.includes(hot)), role).toBeLessThan(all.findIndex((x) => x.includes(cold)));
    await rows.filter({ hasText: hot }).getByRole('link').first().click();
    await p.getByText('Caller wants a price for a device').click();
    await expect(p.locator('details[open]').filter({ hasText: 'Caller wants a price for a device' }).getByRole('listitem').first()).toBeVisible();
    if (role === 'sales') {
      await p.getByRole('button', { name: 'Claim this lead' }).click();
      await expect.poll(async () => (await sql`select owner_id from app.lead where id = ${id}`)[0]!.owner_id).toBe(await staffId('sales'));
      await expect(p.getByText('+15550100142').first()).toBeVisible();
    }
    await p.context().close();
  }
});

test('chat: Sales and an Admin answer a visitor, who reads both', async ({ browser, baseURL }) => {
  const words = `Can I bring a cracked tablet on Sunday? ${tag()}`, v = await open(browser, baseURL!);
  await v.goto('/faq');
  await v.getByRole('button', { name: 'Chat with us' }).click();
  await v.getByLabel('Your message').fill(words);
  await v.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => (await sql`select count(*)::int n from app.chat_message where body = ${words}`)[0]!.n).toBe(1);
  const chatId = (await sql`select chat_id from app.chat_message where body = ${words}`)[0]!.chat_id as string;
  for (const role of ['sales', 'admin'] as const) {
    const p = await staff(browser, baseURL!, role), answer = `Yes, until noon. ${role}`;
    // Sales find it among those who wait; once answered it is no longer there, and an old link opens it
    if (role === 'sales') { await p.goto('/staff/inbox'); await p.locator('.aki-list li').filter({ hasText: words.slice(0, 24) }).first().getByRole('button').click(); } else await p.goto(`/staff/chats/${chatId}`);
    await expect(p.locator('.aki-log')).toContainText(words);
    await p.getByLabel('Answer in the chat').fill(answer);
    await p.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(v.getByText(answer)).toBeVisible({ timeout: 30_000 });
    await p.context().close();
  }
  await v.context().close();
  const p = await staff(browser, baseURL!, 'intake'); await p.goto('/staff/inbox'); await expect(p).toHaveURL(/\/staff$/); await p.context().close();
});

test('documents: an Admin, Intake and Finance each send a PDF that the seller fills in and signs', async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  for (const role of ['admin', 'intake', 'finance'] as const) {
    const t = tag(), to = `sign-${t}@example.test`, title = `Form ${role} ${t}`, p = await staff(browser, baseURL!, role);
    await p.goto('/staff/documents');
    await p.getByLabel(/^PDF, up to/).setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) });
    await p.getByLabel(/^Title/).fill(title);
    await p.getByLabel('Full name').fill('Cleo Seller');
    await p.getByLabel('Email').fill(to);
    await p.getByRole('button', { name: 'Upload and find the places' }).click();
    await expect(p.getByText(/^Found \d+ places/)).toBeVisible();
    await p.getByRole('button', { name: 'Send to be signed' }).click();
    await expect(p.getByTestId('doc-next')).toContainText('Waiting for their signature');
    const link = /\/sign\/[0-9a-f]{64}/.exec(String((await sql`select vars::text v from app.notification_outbox where to_address = ${to} and code = 'document_to_sign'`)[0]?.v))![0];
    const s = await open(browser, baseURL!);
    await s.goto(link);
    await expect(s.getByRole('heading', { level: 1 })).toHaveText(title);
    for (const f of await s.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
    await s.getByLabel(/^Your full name/).fill('Cleo Seller');
    await s.getByRole('checkbox').last().check();
    await s.getByRole('button', { name: 'Sign and finish' }).click();
    await expect(s.getByTestId('sign-done')).toBeVisible();
    await s.context().close();
    await expect.poll(async () => (await sql`select status from app.sign_doc where title = ${title}`)[0]!.status).toBe('signed');
    await expect(async () => { await p.reload(); await expect(p.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
    await p.context().close();
  }
});

test('tips: a seller leaves one, Sales and Intake each see their half, Finance and an Admin the split', async ({ browser, baseURL }) => {
  const a = await sellerWithSale();
  await staffCookie('sales'); await staffCookie('intake');
  // a second sale of this seller, signed for and waiting for its payout
  const sale = (await sql`insert into app.sale (code, title, offer_cents, final_cents, status, seller_id, owner_id, received_by, contact) select app.sale_code(), title, 30500, 30500, 'final_offer_accepted', seller_id, ${await staffId('sales')}, ${await staffId('intake')}, contact from app.sale where id = ${a.saleId} returning id, code`)[0]! as { id: string; code: string };
  await sql`insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (${sale.id}, 1, 'Bill of sale', ${'a'.repeat(64)}, 'Avery Example', '{}')`;
  await sql`insert into app.payout (sale_id, seller_id, amount_cents, method) select id, seller_id, 30500, 'etransfer' from app.sale where id = ${sale.id}`;
  const s = await open(browser, baseURL!, a.cookie);
  await s.goto(`/account/sales/${sale.id}`);
  await s.getByText('Leave a tip for the team (optional)').click();
  await s.getByLabel(/^Or an amount in dollars/).fill('20.01');
  await s.getByRole('button', { name: 'Leave the tip' }).click();
  await expect(s.getByTestId('tip-thanks')).toContainText('$20.01');
  expect((await sql`select amount_cents, tip_cents from app.payout where sale_id = ${sale.id}`)[0]).toMatchObject({ amount_cents: 28499, tip_cents: 2001 });
  await s.context().close();
  for (const [role, share] of [['sales', '$10.01'], ['intake', '$10']] as const) {
    const p = await staff(browser, baseURL!, role);
    await p.goto('/staff/scorecard');
    await expect(p.getByRole('region', { name: 'Your tips' }).getByRole('row').filter({ hasText: sale.code }), role).toContainText(share);
    await p.goto('/staff/money'); await expect(p, `${role} does not see what others get`).toHaveURL(/\/staff$/);
    await p.context().close();
  }
  for (const role of ['finance', 'admin'] as const) {
    const p = await staff(browser, baseURL!, role);
    await p.goto('/staff/money');
    await expect(p.getByRole('region', { name: 'Latest tips' }).getByRole('row').filter({ hasText: sale.code }), role).toContainText('E2E sales $10.01');
    await p.context().close();
  }
});

test('prize game: a visitor picks a box, gets the code, and Sales sees the lead', async ({ browser, baseURL }) => {
  const mail = `win-${tag()}@example.test`, v = await open(browser, baseURL!);
  // every other game was seen, so the next one is the boxes; the button shows from the second page on
  await v.addInitScript(() => { if (!localStorage.getItem('bb.game')) localStorage.setItem('bb.game', JSON.stringify({ seen: ['wheel', 'scratch', 'cups', 'plinko', 'coin', 'dice', 'slots', 'jar'], last: 'jar' })); });
  await v.goto('/faq'); await v.waitForLoadState('networkidle'); await v.goto('/how-it-works');
  await v.getByRole('button', { name: 'Win a bonus' }).click();
  await v.getByTestId('game-box-2').click();
  await v.getByLabel('First name').fill('Gia');
  await v.getByLabel('Email address').fill(mail);
  await v.getByRole('button', { name: 'Send my code' }).click();
  await expect(v.getByRole('heading', { name: 'Your bonus code' })).toBeVisible();
  const won = (await sql`select g.code, g.lead_id, z.label from app.game_play g join app.game_prize z on z.id = g.prize_id where g.email = ${mail}`)[0]!;
  await expect(v.getByRole('dialog').filter({ hasText: 'Your bonus code' })).toContainText(won.code as string);
  await v.context().close();
  const p = await staff(browser, baseURL!, 'sales');
  await p.goto(`/staff/leads/${won.lead_id}`);
  await expect(p.getByText(`Won: ${won.label}`)).toBeVisible();
  await p.context().close();
});
