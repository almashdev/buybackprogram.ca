import { expect, test, type Page } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// A call with Sales, walked for real: Sales set their hours, a business books on the public page, moves and cancels by its
// private link, and Sales see each step. Then Sales book for a lead and save how the call went. SHOTS_DIR=<folder> saves pictures.
test.setTimeout(180_000);

test('a lead books, moves and cancels a call, and Sales set the hours and see the calls', async ({ browser, baseURL }, info) => {
  const sql = db(), run = `${info.project.name}-${Date.now().toString(36)}`, EMAIL = `e2e-call-${run}@example.test`, NAME = `Robin ${run}`, PHONE = `+1 416 555 01${String(Date.now() % 100).padStart(2, '0')}`;
  const look = async (p: Page, name: string) => { await shape(p, name); await axe(p, name); if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/${info.project.name}-${name}.png`, fullPage: true }); };
  const cookie = await staffCookie('sales'); await newsRead('sales');
  const desk = await browser.newContext({ ...info.project.use, baseURL, extraHTTPHeaders: { cookie } }), lead = await browser.newContext({ ...info.project.use, baseURL });
  try {
    const s = await desk.newPage(), v = await lead.newPage(); await noNotice(s); await noNotice(v); s.on('dialog', (d) => void d.accept());
    // the cached answer to "is a time open" is not asked here: the booking page reads the times itself
    await sql`delete from app.call_hours where true`; await sql`update app.call_booking set status = 'cancelled', closed_at = now(), closed_by = 'staff' where status = 'booked'`;
    await v.goto('/book-a-call'); await expect(v.getByTestId('no-times')).toBeVisible();

    // 1. Sales set hours for every day of the week
    await s.goto('/staff/calls');
    for (const day of ['work', '6', '7']) {
      await s.selectOption('#h-day', day); await s.fill('#h-from', '09:00'); await s.fill('#h-to', '20:00');
      await s.getByRole('button', { name: 'Add hours' }).click();
      await expect.poll(async () => (await sql`select count(*)::int n from app.call_hours`)[0]!.n).toBe(day === 'work' ? 5 : day === '6' ? 6 : 7);
      await s.goto('/staff/calls');
    }

    // 2. a business books: an empty form says what is missing and keeps what was typed
    await v.goto('/book-a-call');
    await v.getByLabel('Your name').fill(NAME); await v.getByRole('button', { name: 'Book the call' }).click();
    await expect(v.getByTestId('book-call').getByRole('alert')).toBeVisible(); await expect(v.getByLabel('Your name')).toHaveValue(NAME);
    await look(v, 'book');
    // the first open day is today or tomorrow in Toronto, so the call stands on Today
    await v.getByTestId('slots').getByRole('radio').first().check({ force: true });
    await v.getByLabel('Company (optional)').fill('Example Fleet'); await v.getByLabel('Phone number we call').fill(PHONE); await v.getByLabel('Email address').fill(EMAIL); await v.getByLabel('How many devices?').selectOption('51 to 100');
    await v.getByRole('button', { name: 'Book the call' }).click();
    await v.waitForURL(/\/call\/[0-9a-f]{32,}/); await expect(v.getByTestId('my-call')).toBeVisible();
    await look(v, 'booked');
    const row = async () => (await sql`select b.id, b.status, b.starts_at, b.lead_id from app.call_booking b join app.lead l on l.id = b.lead_id where l.email = ${EMAIL}`);
    const first = (await row())[0]!; expect(first.status).toBe('booked');
    const codes = async () => (await sql`select code from app.notification_outbox where to_address = ${EMAIL} order by created_at, id`).map((x) => x.code);
    expect(await codes()).toEqual(['call_booked']);

    // 3. Sales see it
    await s.goto('/staff/calls'); await expect(s.getByRole('link', { name: new RegExp(NAME) })).toBeVisible(); await look(s, 'staff-calls');
    await s.goto('/staff'); await expect(s.getByText(NAME).first()).toBeVisible(); await look(s, 'today');

    // 4. the lead moves it by the same link
    await v.getByRole('button', { name: 'Move the call' }).click(); await v.getByLabel('Day', { exact: true }).selectOption('1'); await v.getByTestId('slots').getByRole('radio').nth(2).check({ force: true }); await v.getByRole('button', { name: 'Move the call' }).click();
    await expect(v.getByTestId('my-call')).toBeVisible();
    const live = (await row()).filter((r) => r.status === 'booked'); expect(live).toHaveLength(1); expect(String(live[0]!.starts_at)).not.toBe(String(first.starts_at));
    expect(await codes()).toEqual(['call_booked', 'call_moved']);

    // 5. and cancels it
    await v.getByRole('button', { name: 'Cancel the call' }).click(); await v.getByRole('button', { name: 'Yes, cancel the call' }).click();
    await expect(v.getByTestId('pick-call')).toBeVisible(); await look(v, 'cancelled');
    expect((await row()).filter((r) => r.status === 'booked')).toHaveLength(0); expect(await codes()).toEqual(['call_booked', 'call_moved', 'call_cancelled']);

    // 6. Sales book for the lead from the lead page, and save how it went once the call is over
    await s.goto(`/staff/leads/${first.lead_id}#call`); await s.getByText('Book it for them', { exact: true }).click();
    await s.locator('#slot-book').selectOption({ index: 1 }); await s.getByRole('button', { name: 'Book the call' }).click();
    await expect.poll(async () => (await row()).filter((r) => r.status === 'booked').length).toBe(1);
    await s.reload(); await look(s, 'lead');
    await sql`update app.call_booking set starts_at = now() - interval '1 hour', ends_at = now() - interval '40 minutes' where status = 'booked' and lead_id = ${first.lead_id}`;
    await s.reload(); await s.locator('#call-result').selectOption('reached'); await s.getByRole('button', { name: 'Save the result' }).click();
    await expect.poll(async () => (await row()).map((r) => r.status).sort()).toEqual(['cancelled', 'done']);
  } finally { await sql`delete from app.call_hours where true`; await sql.end(); await desk.close(); await lead.close(); }
});
