import { createHash, randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { axe, db, noNotice, shape, staffCookie } from './helpers.ts';

// REQ-050: the Agents page for Admin and for a staff role, and the runner's address.
const closeNews = () => { const t = setInterval(() => { document.querySelector<HTMLButtonElement>('.aknew__ok')?.click(); }, 200); setTimeout(() => clearInterval(t), 5000); };

test('Admin sees the four agents, at 360 px, with buttons a thumb can hit', async ({ browser }) => {
  const ctx = await browser.newContext({ extraHTTPHeaders: { cookie: await staffCookie('admin') }, viewport: { width: 360, height: 740 } });
  const page = await ctx.newPage(); await noNotice(page); await page.addInitScript(closeNews);
  await page.goto('/admin/agents');
  for (const r of ['admin', 'sales', 'intake', 'finance']) await expect(page.getByTestId(`agent-${r}`)).toBeVisible();
  await shape(page, '/admin/agents'); await axe(page, '/admin/agents');
  const small = await page.locator('.akag button, .akag summary').evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).length);
  expect(small, 'controls under 44 px').toBe(0);
  await ctx.close();
});

test('Sales ask their own agent, cancel it, and read a refusal in words', async ({ browser }) => {
  const sql = db();
  try {
    await sql`update app.agent_role set enabled = role = 'sales'`;
    const ctx = await browser.newContext({ extraHTTPHeaders: { cookie: await staffCookie('sales') }, ...test.info().project.use });
    const page = await ctx.newPage(); await noNotice(page);
    await sql`delete from app.staff_release_seen where staff_id in (select id from app.staff where email like 'e2e-sales-%')`;
    await page.goto('/staff/agents');
    // What's new opens for sure and is closed by hand: it takes the focus when it opens, and text typed at that moment is lost
    await page.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = e.scrollHeight; }); // read to the end, as staff do
    await page.getByTestId('whats-new-dismiss').click();
    await expect(page.getByTestId('whats-new-dismiss')).toBeHidden();
    await expect(page.getByTestId('agent-sales')).toBeVisible();
    await expect(page.getByTestId('agent-finance')).toHaveCount(0);
    const title = `Look up a sale ${test.info().project.name}`;
    await page.getByLabel('What should it do').fill(title);
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Asked.' })).toBeVisible();
    const item = page.locator('.akag-items li').filter({ hasText: title }).first();
    await item.getByRole('button', { name: /^Cancel AG-/ }).click();
    await expect(page.locator('.akag-items li').filter({ hasText: title }).first()).toContainText('Cancelled');
    await shape(page, '/staff/agents'); await axe(page, '/staff/agents');
    await sql`update app.agent_role set enabled = false`;
    await page.getByLabel('What should it do').fill(title);
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'The Sales agent is switched off.' })).toBeVisible();
    await ctx.close();
  } finally { await sql`update app.agent_role set enabled = false`; await sql.end(); }
});

test('the runner address answers an agent key only', async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'user-agent': 'almash-agents/1' } });
  const say = (key: string | null, op: string) => api.post('/api/agent', { data: { op }, headers: key ? { authorization: `Bearer ${key}` } : {} });
  const key = `agk_${randomBytes(32).toString('hex')}`;
  expect((await say(null, 'alive')).status()).toBe(401);
  expect((await say(key, 'alive')).status()).toBe(401);
  const sql = db();
  try { await sql`select app._agent_setup_make(${sql.json({ intake: createHash('sha256').update(key).digest('hex') })})`; } finally { await sql.end(); }
  const r = await say(key, 'alive');
  expect(r.status()).toBe(200);
  expect(await r.json()).toMatchObject({ business: 'BuyBack Program', role: 'intake', enabled: false });
  expect((await say(key, 'next')).status(), 'an agent that is off gets no work').toBe(403);
  await api.dispose();
});
