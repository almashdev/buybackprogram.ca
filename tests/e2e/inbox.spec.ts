import { expect, test, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// almash REQ-150: one inbox for Sales. Who waits is there, an answer reaches the chat, an old link opens the same conversation, and mail set
// aside is here and not on Leads.
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
async function as(page: Page, role: 'admin' | 'sales' | 'intake') { await noNotice(page); await page.context().addCookies([cookie(await staffCookie(role))]); await newsRead(role); }
async function chat(words: string): Promise<string> {
  const sql = db();
  try {
    const token = (await sql`select app.chat_send(${sql.json({ body: words, visitor: `e2e-${Math.random().toString(36).slice(2)}` })}) ->> 'token' as t`)[0]!.t as string;
    await sql`select app.chat_handoff(${token}, null)`;
    return (await sql`select id from app.chat where token = ${token}`)[0]!.id as string;
  } finally { await sql.end(); }
}
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true }); };

test('a chat that waits is answered in the inbox', async ({ page }) => {
  const words = `Do you buy a cracked tablet ${Date.now()}?`, id = await chat(words), sql = db();
  try {
    await as(page, 'sales');
    await page.goto('/staff/inbox');
    const row = page.locator('.aki-list li').filter({ hasText: words });
    await expect(row).toContainText('Waits');
    await shape(page, 'the inbox'); await axe(page, 'the inbox'); await shot(page, 'inbox');
    await row.getByRole('button').click();
    await expect(page.locator('.aki-log')).toContainText(words);
    await expect(page).toHaveTitle(/./); // the address changed: the title is set again a moment later
    await shape(page, 'a conversation'); await axe(page, 'a conversation'); await shot(page, 'thread');
    await page.getByLabel('Answer in the chat').fill('Yes, we do.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.aki-log')).toContainText('Yes, we do.');
    await expect(page.locator('.aki-thread header')).not.toContainText('Waits');
    expect((await sql`select count(*)::int n from app.chat_message where chat_id = ${id} and sender = 'staff' and body = 'Yes, we do.'`)[0]!.n).toBe(1);
    await page.goto(`/staff/chats/${id}`);
    await expect(page).toHaveURL(new RegExp(`/staff/inbox\\?c=chat(:|%3A)${id}$`));
    await expect(page.locator('.aki-log')).toContainText('Yes, we do.');
    const close = page.getByRole('button', { name: 'Close the chat', exact: true });
    await expect(close).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    await expect(close).toBeInViewport(); // on a wide screen too, where the list is long
    await shape(page, 'an open chat'); await axe(page, 'an open chat'); await shot(page, 'close');
    await close.click();
    await expect.poll(async () => (await sql`select status from app.chat where id = ${id}`)[0]!.status).toBe('closed');
    await expect(close).toBeHidden({ timeout: 25_000 }); // the page asks again every 20 seconds
  } finally { await sql.end(); }
});

test('mail set aside is in the inbox and becomes a lead there; Intake has no inbox', async ({ page }) => {
  const sql = db(), stamp = Date.now(), subject = `Weekly news ${stamp}`, from = `news-${stamp}@shop.example.test`;
  try {
    await sql`select app.inbox_mail_in(${sql.json({ message_id: `<${Date.now()}@example.test>`, from, name: 'Shop News', subject, text: 'Our offers of this week.', why: 'automatic' })})`;
    await as(page, 'sales');
    await page.goto('/staff/leads?view=aside');
    await expect(page).toHaveURL(/\/staff\/inbox\?view=aside$/);
    const row = page.locator('tbody tr').filter({ hasText: subject });
    await expect(row).toBeVisible();
    await shape(page, 'mail set aside'); await axe(page, 'mail set aside'); await shot(page, 'aside');
    await row.getByRole('button', { name: 'This is a customer' }).click();
    await expect.poll(async () => (await sql`select count(*)::int n from app.lead where email = ${from}`)[0]!.n).toBeGreaterThan(0);
    await expect(page.locator('tbody tr').filter({ hasText: subject })).toHaveCount(0);
    await page.context().clearCookies(); await as(page, 'intake');
    await page.goto('/staff/inbox');
    await expect(page).not.toHaveURL(/inbox$/);
  } finally { await sql.end(); }
});

test('the phone app has the same inbox: list, thread, answer; a read key and Intake cannot', async ({ playwright, baseURL }) => {
  const key = async (role: 'sales' | 'intake', scope: string) => {
    await staffCookie(role); const sql = db();
    try { return (await sql`select app.api_token_new(id, 'e2e phone', ${scope}, null, 1) ->> 'token' as t from app.staff where role = ${role} and email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.t as string; } finally { await sql.end(); }
  };
  const words = `Do you buy a watch ${Date.now()}?`, c = `chat:${await chat(words)}`, sales = await key('sales', 'write'), intake = await key('intake', 'write'), reader = await key('sales', 'read');
  const web = await playwright.request.newContext({ baseURL }), head = (k: string) => ({ authorization: `Bearer ${k}` });
  const get = async (k: string, q: string) => { const r = await web.get(`/api/m/v1/staff/inbox${q}`, { headers: head(k) }); return { status: r.status(), text: await r.text() }; };
  const post = async (k: string, data: object) => (await web.post('/api/m/v1/staff/inbox', { headers: head(k), data })).status();
  expect((await get(sales, '?tab=waiting')).text).toContain(words);
  expect((await get(sales, `/thread?c=${encodeURIComponent(c)}`)).text).toContain(words);
  const answer = { action: 'do', do: 'reply', c, channel: 'chat', id: c.slice(5), body: 'Yes, from the app.' };
  expect(await post(reader, answer)).toBe(403); expect(await post(intake, answer)).toBeGreaterThanOrEqual(400); expect((await get(intake, '')).status).toBeGreaterThanOrEqual(400);
  expect((await get(sales, `/thread?c=${encodeURIComponent(c)}`)).text).not.toContain('Yes, from the app.');
  expect(await post(sales, answer)).toBe(200); expect(await post(sales, { action: 'read', what: 'list' })).toBe(400);
  expect((await get(sales, `/thread?c=${encodeURIComponent(c)}`)).text).toContain('Yes, from the app.');
  expect((await get(sales, '?tab=waiting')).text).not.toContain(words);
  expect((await get(sales, '/find?q=example')).status).toBe(200);
  await web.dispose();
});
