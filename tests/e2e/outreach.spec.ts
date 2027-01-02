import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers.ts';

// Outreach (0177): Sales add companies and ask, an Admin reads and approves, and the message stands in the queue of the fake mail provider.
test('companies are added, approved by an Admin and written to', async ({ browser }) => {
  const sql = db(), id = `${Date.now().toString(36)}${test.info().project.use.viewport?.width}`, use = test.info().project.use;
  const open = async (role: 'sales' | 'admin') => { const c = await browser.newContext({ ...use, extraHTTPHeaders: { cookie: await staffCookie(role) } }); await newsRead(role); const p = await c.newPage(); await noNotice(p); return p; };
  const before = await sql`select key, value from app.setting where key in ('outreach_enabled', 'company_address')`;
  const [shop, courier] = [`shop-${id}.test`, `courier-${id}.test`];
  try {
    await sql`update app.setting set value = 'false'::jsonb where key = 'outreach_enabled'`;
    const sales = await open('sales');
    await sales.goto('/staff/outreach?view=add');
    await expect(sales.getByText('Nothing leaves: outreach is switched off')).toBeVisible();
    await sales.getByLabel('Kind').selectOption('partner');
    await sales.getByLabel('Company', { exact: true }).fill(`Shop ${id}`); await sales.getByLabel('City or town').fill('Toronto');
    await sales.getByLabel('Their website', { exact: true }).fill(shop); await sales.getByLabel('Business email').fill(`shop.${id}@gmail.com`);
    await sales.getByLabel('The page of their website with this address').fill(`${shop}/contact`); await sales.getByLabel('Day you saw it there').fill(new Date(Date.now() - 864e5).toISOString().slice(0, 10));
    await sales.getByLabel('Why our message fits their work').fill('They sell used phones'); await sales.getByLabel('I read the page').check();
    await sales.getByRole('button', { name: 'Add the company' }).click();
    await expect(sales.locator('form [role=alert]')).toContainText(/free|personal/i);
    await expect(sales.getByLabel('Company', { exact: true }), 'a refusal keeps what was typed').toHaveValue(`Shop ${id}`);
    await expect(sales.getByLabel('Kind')).toHaveValue('partner'); await expect(sales.getByLabel('I read the page')).toBeChecked();
    await sales.getByLabel('Business email').fill(`info@${shop}`);
    await sales.getByRole('button', { name: 'Add the company' }).click();
    await expect(sales.getByText('Added. It is at the top of Companies.').first()).toBeVisible();

    const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    await sales.getByLabel('Paste the list (CSV)').fill(`kind,company,place,website,email,page,date,why\nbulk,"Courier, ${id}",Ottawa,${courier},info@${courier},${courier}/contact,${day},Drivers use phones\npartner,Shop again,Toronto,${shop},info@${shop},${shop}/contact,${day},They sell phones`);
    await sales.getByLabel('I read each page').check();
    await sales.getByRole('button', { name: 'Check the list' }).click();
    await expect(sales.getByRole('heading', { name: 'Your list: 1 of 2 can be added' })).toBeVisible();
    await shape(sales, 'the checked list'); await axe(sales, 'the checked list');
    await sales.getByRole('button', { name: 'Add the company' }).last().click();
    await sales.waitForURL(/\/staff\/outreach$/);
    await sales.goto('/staff/outreach'); // a tab that changes colour is measured half way
    await shape(sales, '/staff/outreach'); await axe(sales, '/staff/outreach');

    await sales.getByRole('checkbox', { name: `Shop ${id}` }).check();
    await sales.getByRole('button', { name: 'Ask an Admin to approve' }).click();
    await sales.waitForURL(/view=approve/);
    await expect(sales.getByText(`info@${shop}`).first()).toBeVisible();
    await expect(sales.getByRole('button', { name: 'Approve these messages' })).toHaveCount(0);

    const admin = await open('admin');
    await admin.goto('/staff/outreach?view=approve');
    const batch = admin.locator('section.pc', { hasText: `info@${shop}` });
    await expect(batch.getByText(`Shop ${id}`).first()).toBeVisible(); await expect(batch.getByText('Hello,').first()).toBeVisible();
    await shape(admin, 'to approve'); await axe(admin, 'to approve');
    admin.on('dialog', (d) => void d.accept());
    await batch.getByRole('button', { name: 'Approve these messages' }).click();
    await expect(batch).toHaveCount(0);

    // a Tuesday at 10 in the morning in Toronto, whatever the clock of this run says
    const tuesday = new Date(); tuesday.setUTCDate(tuesday.getUTCDate() + ((9 - tuesday.getUTCDay()) % 7 || 7)); tuesday.setUTCHours(15, 0, 0, 0);
    const message = () => sql`select m.status, b.to_address recipient, b.vars ->> 'company_address' address from app.outreach_message m join app.outreach_prospect p on p.id = m.prospect_id left join app.notification_outbox b on b.id = m.outbox_id where p.email = ${`info@${shop}`} and m.step = 1`;
    await sql`select app.outreach_tick(${tuesday.toISOString()}::timestamptz)`;
    expect((await message())[0]!.status, 'nothing leaves while the switch is off').toBe('planned');
    await sql`update app.setting set value = 'true'::jsonb where key = 'outreach_enabled'`;
    await sql`update app.setting set value = '"1 Example St, Toronto"'::jsonb where key = 'company_address'`;
    const pid = (await sql`select id from app.outreach_prospect where email = ${`info@${shop}`}`)[0]!.id as string;
    // the real minute job may take it back outside the hours, so ask again until the page shows it
    await expect(async () => {
      await sql`select app.outreach_tick(${tuesday.toISOString()}::timestamptz)`;
      const m = (await message())[0]!; expect(['queued', 'sent']).toContain(m.status); expect(m.recipient).toBe(`info@${shop}`); expect(m.address).toBe('1 Example St, Toronto');
      await admin.goto(`/staff/outreach/${pid}`);
      await expect(admin.getByText(/Email queued|Written to, 1 of 3/).first()).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await shape(admin, 'one company'); await axe(admin, 'one company');
  } finally {
    for (const b of before) await sql`update app.setting set value = ${sql.json(b.value)} where key = ${b.key}`;
    await sql`delete from app.outreach_prospect where company like ${`%${id}%`}`.catch(() => undefined);
    await sql.end();
  }
});
