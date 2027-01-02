import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers.ts';

// 0181: a lead in the turn of a colleague cannot be claimed, and one message goes to everybody who waits except who is left out.
test('the turn of a colleague, and a message to everybody who waits', async ({ browser }) => {
  const sql = db(), use = test.info().project.use, tag = `${Date.now().toString(36)}${use.viewport?.width}`;
  const c = await browser.newContext({ ...use, extraHTTPHeaders: { cookie: await staffCookie('sales') } }); await newsRead('sales');
  const page = await c.newPage(); await noNotice(page);
  const quiet = await sql`select key, value from app.setting where key like 'text_quiet_%'`, other = (await sql`select md5(${tag})::uuid as id`)[0]!.id as string;
  const lead = async (name: string, days: number) => (await sql`insert into app.lead (name, email, kind, form, status, device, created_at, first_reply_due_at) values (${`${name} ${tag}`}, ${`${name}-${tag}@people.example`.toLowerCase()}, 'sell', 'sell', 'new', '{"model_name": "iPhone 13"}', now() - make_interval(days => ${days}), now() - interval '1 hour') returning id`)[0]!.id as string;
  const sent = async (name: string) => Number((await sql`select count(*) from app.notification_outbox where code = 'lead_still_waiting' and to_address = ${`${name}-${tag}@people.example`.toLowerCase()}`)[0]!.count);
  try {
    await sql`update app.setting set value = '0'::jsonb where key like 'text_quiet_%'`;
    await sql`insert into app.staff (id, email, name, role) values (${other}, ${`e2e-turn-${tag}@example.test`}, 'Robin Example', 'sales')`;
    const turn = await lead('Turn', 0);
    await sql`update app.lead set wave = 1, offered_to = ${other}, offered_at = now(), offered_until = now() + interval '5 minutes' where id = ${turn}`;
    await page.goto(`/staff/leads/${turn}`);
    await expect(page.getByTestId('turn')).toContainText('Offered to Robin Example until');
    await expect(page.getByRole('button', { name: 'Claim this lead' })).toHaveCount(0);
    await shape(page, 'a lead in a turn'); await axe(page, 'a lead in a turn');
    await sql`update app.lead set offered_until = now() where id = ${turn}`;
    await page.reload();
    await expect(page.getByRole('button', { name: 'Claim this lead' })).toBeVisible();

    await lead('Goes', 9); await lead('Stays', 8);
    await page.goto('/staff/inbox');
    await page.getByRole('link', { name: 'Write to everybody who waits' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Write to everybody who waits' })).toBeVisible();
    await expect(page.getByText('You wrote to us about selling your iPhone 13').first()).toBeVisible();
    await shape(page, 'write to everybody'); await axe(page, 'write to everybody');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/write-${use.viewport?.width}.png`, fullPage: true });
    // only the one of this test gets it
    for (const box of await page.getByRole('checkbox').all()) if (!(await box.evaluate((e, t) => e.closest('label')!.textContent!.includes(t), `Goes ${tag}`))) await box.uncheck();
    await page.getByRole('button', { name: 'Send to 1 person' }).click();
    await expect(page.getByText('Sent to 1 person.')).toBeVisible();
    expect([await sent('Goes'), await sent('Stays')]).toEqual([1, 0]);
    await expect(page.getByRole('row').filter({ hasText: `Goes ${tag}` }).getByText('We wrote to them today.')).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/sent-${use.viewport?.width}.png`, fullPage: true });
  } finally {
    for (const q of quiet) await sql`update app.setting set value = ${sql.json(q.value)} where key = ${q.key}`;
    await sql`update app.staff set active = false where id = ${other}`;
    await sql.end(); await c.close();
  }
});

test('the phone app reads the same preview and sends the same way; Intake cannot', async ({ playwright, baseURL }) => {
  const sql = db(), email = `app-${Date.now()}@people.example`;
  const key = async (role: 'sales' | 'intake') => { await staffCookie(role); return (await sql`select app.api_token_new(id, 'e2e phone', 'write', null, 1) ->> 'token' as t from app.staff where role = ${role} and email like ${`e2e-${role}-%`} order by created_at desc limit 1`)[0]!.t as string; };
  const quiet = await sql`select key, value from app.setting where key like 'text_quiet_%'`, web = await playwright.request.newContext({ baseURL }), url = '/api/m/v1/staff/inbox/write', head = (k: string) => ({ authorization: `Bearer ${k}` });
  try {
    await sql`update app.setting set value = '0'::jsonb where key like 'text_quiet_%'`;
    const sales = await key('sales'), intake = await key('intake');
    const id = (await sql`insert into app.lead (name, email, kind, form, status, created_at) values ('App Example', ${email}, 'contact', 'contact', 'new', now() - interval '20 days') returning id`)[0]!.id as string;
    const look = JSON.parse(await (await web.get(url, { headers: head(sales) })).text()), d = look.data ?? look;
    expect(d.rows.find((r: { id: string }) => r.id === id)?.text).toContain('Hello App,');
    expect((await web.get(url, { headers: head(intake) })).status()).toBeGreaterThanOrEqual(400);
    expect((await web.post(url, { headers: head(sales), data: { ids: [id], version: 'old' } })).status()).toBeGreaterThanOrEqual(400);
    const sent = await web.post(url, { headers: head(sales), data: { ids: [id], version: d.version } });
    expect(sent.status()).toBe(200); expect(await sent.text()).toContain('Sent to 1 person.');
    expect(Number((await sql`select count(*) from app.notification_outbox where code = 'lead_still_waiting' and to_address = ${email}`)[0]!.count)).toBe(1);
  } finally { for (const q of quiet) await sql`update app.setting set value = ${sql.json(q.value)} where key = ${q.key}`; await sql.end(); await web.dispose(); }
});
