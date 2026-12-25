import sharp from 'sharp';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { axe, db, noNotice, shape, staffCookie } from './helpers';

// One sale walked for real, from the home page to paid, by its seller (on a phone), Intake and Finance (at a desk), with the
// fake email and text providers. It holds the owner's rule REQ-028: a phone goes through the seller's self-test and the staff
// checklist, every deduction has its evidence, and nothing is paid before the seller signs. The emails queued at each step
// are read from the outbox. It runs once, in the desktop project (playwright.config.ts). SHOTS_DIR=<folder> also saves a picture of each screen.
test.setTimeout(300_000);

const run = Date.now().toString(36), EMAIL = `e2e-flow-${run}@example.test`, NAME = 'Avery Example';
const PHONE = { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } as const;
const luhn = (b: string) => { let sum = 0; [...b].forEach((c, i) => { let d = Number(c); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; }); return b + String((10 - (sum % 10)) % 10); };

test('a phone is quoted, tested, repriced with evidence, signed for, paid and certified', async ({ browser, baseURL }) => {
  const sql = db();
  const shot = async (p: Page, name: string) => { if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, fullPage: true }); };
  /** The seller's screen at a step: right shape, no accessibility fault. */
  const look = async (p: Page, name: string) => { await shape(p, name); await axe(p, name); await shot(p, name); };
  const open: BrowserContext[] = [];
  const person = async (cookie?: string) => {
    const c = await browser.newContext({ baseURL, ...(cookie ? { viewport: { width: 1440, height: 900 } } : PHONE), permissions: ['geolocation'] });
    open.push(c);
    if (cookie) { const i = cookie.indexOf('='); await c.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: new URL(baseURL!).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }]); }
    const p = await c.newPage(); p.setDefaultTimeout(20_000); await noNotice(p); p.on('dialog', (d) => void d.accept());
    if (cookie) await p.addLocatorHandler(p.getByTestId('whats-new'), async (news) => { await news.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await news.locator('.aknew__ok').click(); }); // read once, as staff do
    return p;
  };
  let seen = 0;
  /** The seller's emails queued since the last look, oldest first. */
  const mails = async (want: string[], step: string) => {
    await expect.poll(async () => (await sql`select code from app.notification_outbox where to_address = ${EMAIL} order by created_at, id`).slice(seen).map((x) => x.code as string).sort(), { message: `emails queued: ${step}` }).toEqual([...want].sort());
    seen += want.length;
  };
  const card = (p: Page) => p.getByTestId('next-card');
  try {
    // 1. the home page: a quote from the price table, and the request
    const s = await person();
    await s.goto('/#estimator');
    await s.selectOption('#est-type', 'iphone'); await s.selectOption('#est-model', 'iphone-13'); await s.selectOption('#est-storage', '128GB'); await s.selectOption('#est-lock', 'unlocked');
    await s.getByRole('button', { name: /^Good/ }).click(); await s.getByRole('button', { name: 'Get my quote' }).click();
    await s.getByRole('button', { name: 'Claim this offer' }).click();
    await s.locator('#claim [name="name"]').fill(NAME); await s.locator('#claim [name="email"]').fill(EMAIL);
    await s.locator('#claim form').evaluate((f: HTMLFormElement) => f.requestSubmit());
    await s.getByRole('link', { name: 'See your request' }).click();
    await expect(card(s).getByRole('heading', { name: 'We have your request' })).toBeVisible();
    await look(s, '01-request');
    await mails(['sell_request_received'], 'the request');

    // 2. the offer, accepted and signed
    await s.getByRole('button', { name: 'Accept this quote' }).click();
    await expect(card(s).getByRole('heading', { name: 'Read your offer and sign' })).toBeVisible();
    const token = /\/sale\/([0-9a-f]+)/.exec(s.url())![1]!;
    const row = async () => (await sql`select id, code, status, offer_cents, final_cents from app.sale where token = ${token}`)[0]!;
    const sale = await row(), id = sale.id as string;
    await look(s, '02-offer');
    await s.locator('#sign [name="name"]').fill(NAME); await s.locator('#sign [name="line1"]').fill('1 Example Street'); await s.locator('#sign [name="city"]').fill('Toronto'); await s.locator('#sign [name="postal"]').fill('M5V 1A1');
    if (!(await s.locator('#sign [name="payout_detail"]').inputValue())) await s.locator('#sign [name="payout_detail"]').fill(EMAIL);
    for (const k of ['owner', 'not_stolen', 'signed_out', 'truthful']) await s.locator(`#sign [name="d_${k}"]`).check();
    await s.getByRole('button', { name: /and sign$/ }).click();
    await expect(card(s).getByRole('heading', { name: 'Get your device ready' })).toBeVisible();
    await mails(['bill_of_sale_signed', 'seller_account_created', 'seller_identity_needed'], 'signed');

    // 3. a get-ready tick is still there after the page is opened again
    await s.getByLabel('Back up anything you want to keep').check();
    await expect.poll(async () => (await sql`select ready_steps from app.sale where id = ${id}`)[0]!.ready_steps).toEqual(['back_up']);
    await s.reload();
    await expect(s.getByLabel('Back up anything you want to keep')).toBeChecked();
    await look(s, '03-get-ready');

    // 4. the seller's own test, on the phone: the speaker fails, some are answered, the rest skipped with a reason
    await s.getByRole('button', { name: 'Get the test code' }).click();
    await s.getByTestId('test-link').click();
    await s.getByTestId('begin').click();
    for (let n = 0; n < 40; n++) {
      await expect(s.getByTestId('step').or(s.getByTestId('summary'))).toBeVisible();
      if (await s.getByTestId('summary').isVisible()) break;
      const item = (await s.getByTestId('step').getAttribute('data-item'))!;
      if (item === 'speaker') { await s.getByTestId('start').click(); await s.getByTestId('no').click(); }
      else if (['brightness', 'proximity', 'bluetooth', 'earpiece'].includes(item)) await s.getByTestId('yes').click();
      else { await s.getByTestId('skip-open').click(); await s.getByTestId('skip-reason').fill('Nothing here to test it with'); await s.getByTestId('skip').click(); }
      await expect(s.locator(`[data-testid="step"][data-item="${item}"]`)).toHaveCount(0);
    }
    await s.getByTestId('finish').click();
    await expect(s.getByTestId('self-test-done')).toBeVisible();
    await mails(['device_self_test_received'], 'the self-test');

    // 5. Intake sends the label; the seller opens it, packs, and follows the parcel
    const it = await person(await staffCookie('intake'));
    const picture = { name: 'photo.png', mimeType: 'image/png', buffer: await s.screenshot() };
    await it.goto(`/staff/sales/${id}`);
    await expect(it.getByText('The seller has ticked: backed up.')).toBeVisible();
    // What's new opens once the page has loaded and can take the focus from a field that is being typed in
    await expect(async () => { const f = it.getByLabel('Tracking number of the prepaid label'); await f.fill('1234567890123456'); await expect(f).toHaveValue('1234567890123456', { timeout: 500 }); }).toPass();
    await it.getByTestId('label-file-input').setInputFiles(picture);
    await expect.poll(async () => (await sql`select count(*)::int n from app.document where sale_id = ${id} and kind = 'label'`)[0]!.n).toBe(1);
    await it.getByRole('button', { name: 'Save and email the label details' }).click();
    await expect.poll(async () => (await row()).status).toBe('label_sent');
    await mails(['device_label_ready'], 'the label');
    await s.goto(`/sale/${token}`);
    await expect(card(s).getByRole('heading', { name: 'Your prepaid label is ready' })).toBeVisible();
    const label = await card(s).getByRole('link', { name: 'Open the label' }).getAttribute('href');
    expect((await s.request.get(label!)).status(), 'the seller opens the label file').toBe(200);
    await expect(s.getByTestId('tracking').getByRole('link')).toHaveAttribute('href', /canadapost-postescanada\.ca.*1234567890123456/);
    expect((await s.request.get(`/sale/${token}/slip`)).status()).toBe(200);
    await look(s, '04-label');

    // 6. Intake receives it and works through the checklist: the screen is scratched, with a photo; the speaker fails
    await it.goto(`/staff/sales/${id}`);
    await it.getByRole('button', { name: 'Receive it now (the device is here)' }).click();
    await expect.poll(async () => (await row()).status).toBe('received');
    await mails(['device_received'], 'received');
    await s.reload(); await expect(card(s).getByRole('heading', { name: 'Your device is with us' })).toBeVisible(); await look(s, '05-received');
    await it.goto(`/staff/sales/${id}`);
    await it.getByRole('link', { name: 'Test this device' }).click();
    const begin = it.getByRole('button', { name: /start/i });
    await expect(it.getByTestId('staff-checklist').or(begin)).toBeVisible();
    if (await begin.isVisible()) await begin.click();
    await expect(it.getByTestId('staff-checklist')).toBeVisible();
    const device = (await sql`select id from app.sale_device where sale_id = ${id}`)[0]!.id as string;
    const intakeId = (await sql`select id from app.staff where role = 'intake' and email like 'e2e-intake-%' order by created_at desc limit 1`)[0]!.id as string;
    const door = async (call: string, name: string, p: object, who = intakeId) => (await sql`select app.door(${who}, 'aal2', ${call}, ${name}, ${sql.json(p as never)}) r`)[0]!.r;
    type Item = { key: string; section: string; widget: string; photo: string; choices: Array<{ id: string; label: string; outcome: string }> };
    const items = (await door('staff_read', 'intake_test_get', { device_id: device })).items as Item[];
    // on the screen: the scratched glass, first refused without its photo, then with it and a ruler beside the scratch
    const deep = items.find((x) => x.key === 'scr_ml')!, block = it.locator('[data-item="scr_ml"]');
    await it.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${deep.section}`) }).click();
    await block.getByRole('button', { name: deep.choices.find((c) => c.id === 'deep')!.label, exact: true }).click();
    await expect(block.getByText(/^Needs .*photo/)).toBeVisible();
    await it.getByTestId('photos-scr_ml-input').setInputFiles(picture);
    await expect(block.getByRole('link', { name: 'Photo 1' })).toBeVisible();
    await block.getByLabel('A ruler or coin is in the photo for scale').click(); // it ticks once the server has saved it
    await expect(block.getByText(/^Needs/)).toHaveCount(0);
    await shot(it, '06-staff-checklist');
    // the rest of the list the same way, straight through the door (the database holds the rules, the screen only shows them)
    const photo = (await sql`select id from app.document where sale_id = ${id} and kind = 'intake_photo' limit 1`)[0]!.id as string;
    for (const x of items.filter((i) => i.key !== 'scr_ml')) {
      const v: Record<string, unknown> = { device_id: device, item: x.key, retested: true };
      if (x.key === 'fn_speaker') v.outcome = 'fail';
      else if (x.key === 'id_imei') Object.assign(v, { outcome: 'pass', value: { text: luhn(`35${String(Date.now()).slice(-12)}`) } });
      else if (x.key === 'id_imei2' || x.key === 'bat_cycles') v.choice = 'absent';
      else if (x.widget === 'choice') v.choice = x.choices.find((c) => c.outcome === 'pass')!.id;
      else if (x.key === 'id_serial') Object.assign(v, { outcome: 'pass', value: { text: `E2E${run.toUpperCase().slice(-6)}` } });
      else if (x.widget === 'text') Object.assign(v, { outcome: 'pass', value: { text: 'MLPF3VC/A' } });
      else if (x.widget === 'number') Object.assign(v, { outcome: 'pass', value: { number: '91' } });
      else v.outcome = 'pass';
      if (x.photo === 'always' || v.outcome === 'fail') v.doc_ids = [photo];
      await door('staff_do', 'intake_test_save', v);
    }
    await it.reload();
    await it.getByRole('button', { name: /finish/i }).first().click();
    await expect.poll(async () => (await sql`select graded_condition c from app.sale_device where id = ${device}`)[0]!.c, { message: 'the checklist gives the grade' }).not.toBeNull();
    const dev = (await sql`select graded_condition, quoted_condition, unit_cents, final_unit_cents, wipe_method from app.sale_device where id = ${device}`)[0]!;
    expect(dev.final_unit_cents, 'the grade found lowers the price').toBeLessThan(dev.unit_cents as number);
    expect(dev.wipe_method, 'the reset check records how it was erased').toBe('factory_reset');

    // 7. the inspection cannot finish before the evidence is complete; then the lower offer goes out
    await it.goto(`/staff/sales/${id}`);
    await it.getByLabel(/^Reason, when the price is lower/).fill('Deep scratches on the glass, and the speaker does not work');
    await it.getByRole('button', { name: 'Finish the inspection' }).click();
    await expect(it.locator('.pc', { hasText: 'Inspect and grade' }).getByRole('alert')).toContainText(/IMEI|evidence|photo/i);
    expect((await row()).status).toBe('received');
    expect((await sql`select imei_check from app.sale_device where id = ${device}`)[0]!.imei_check, 'the checklist holds the IMEI check').toBe('clear');
    const more = await it.locator('.pc', { hasText: 'Evidence for each price change' }).getByText(/Photos \d+ of \d+/).textContent();
    const [have, need] = /Photos (\d+) of (\d+)/.exec(more!)!.slice(1).map(Number) as [number, number];
    for (let n = have; n < need; n++) { await it.getByTestId('device-photos-1-input').setInputFiles(picture); await expect.poll(async () => (await sql`select count(*)::int n from app.document where device_id = ${device} and kind = 'intake_photo'`)[0]!.n).toBeGreaterThan(n); }
    await it.reload();
    await shot(it, '07-staff-evidence');
    await it.getByLabel(/^Reason, when the price is lower/).fill('Deep scratches on the glass, and the speaker does not work');
    await it.getByRole('button', { name: 'Finish the inspection' }).click();
    await expect.poll(async () => (await row()).status).toBe('final_offer_sent');
    await mails(['final_offer_ready'], 'the final offer');

    // 8. nothing can be paid before the seller signs: there is no payout to pay
    const fin = await person(await staffCookie('finance'));
    await fin.goto('/staff/payouts');
    await expect(fin.getByRole('link', { name: sale.code as string })).toHaveCount(0);
    expect((await sql`select count(*)::int n from app.payout where sale_id = ${id}`)[0]!.n).toBe(0);

    // 9. the seller sees what was found, with the photos, and signs the lower price
    await s.goto(`/sale/${token}`);
    await expect(card(s).getByRole('heading', { name: /^Your final offer is \$/ })).toBeVisible();
    await expect(card(s)).toContainText('Please answer by');
    await expect(s.locator('#final-offer').getByTestId('photo-grid').getByRole('img').first()).toHaveAttribute('alt', /Inspection photo 1 of \d+, opens full size/);
    for (const im of await s.getByTestId('photo-grid').getByRole('img').all()) { await im.scrollIntoViewIfNeeded(); await expect.poll(() => im.evaluate((x: HTMLImageElement) => x.naturalWidth), { message: 'the photo shows' }).toBeGreaterThan(0); }
    await expect(s.getByTestId('tests-loud')).toContainText('Failed'); expect(await s.locator('main').textContent(), 'no double full stop').not.toContain('..');
    await look(s, '08-final-offer');
    await s.locator('#fa-name').fill(NAME); await s.locator('[name="d_seen"]').check();
    await s.getByRole('button', { name: /^Sign and accept/ }).click();
    await expect(s.getByTestId('price-change-signed')).toContainText(`as ${NAME}`);
    await mails(['final_offer_signed'], 'the price change signed');

    // 10. signed, and still not payable: no ID yet
    await fin.goto('/staff/payouts');
    const pay = fin.locator('tr', { hasText: sale.code as string });
    await expect(pay).toContainText(/ID/); await expect(pay.getByRole('button')).toHaveCount(0);
    const payout = (await sql`select id, amount_cents from app.payout where sale_id = ${id}`)[0]!;
    const finId = (await sql`select id from app.staff where role = 'finance' and email like 'e2e-finance-%' order by created_at desc limit 1`)[0]!.id as string;
    await expect(door('staff_do', 'payout_prepare', { id: payout.id }, finId), 'the database refuses too').rejects.toThrow(/ID/);
    await shot(fin, '09-payout-blocked');
    // a photo that can be read: one that is too small, dark or blurred is asked for again (scripts/smoke.mjs)
    const words = ['SAMPLE CARD', NAME, '1 Example St, Toronto', 'Not a real document'].map((t, i) => `<text x="60" y="${150 + i * 130}" font-size="64">${t}</text>`).join('');
    const idCard = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760"><rect width="1200" height="760" fill="#cfd8e3"/>${words}</svg>`)).jpeg().toBuffer();
    await s.getByTestId('id-photo-input').setInputFiles({ name: 'id.jpg', mimeType: 'image/jpeg', buffer: idCard });
    await expect(s.getByText('Your ID is with us for review.')).toBeVisible();
    await fin.goto('/staff/identity');
    await fin.locator('.pc', { hasText: NAME }).filter({ hasText: sale.code as string }).getByRole('button', { name: 'Approve: the name matches' }).click();
    await expect.poll(async () => (await sql`select status from app.identity_check where sale_id = ${id}`)[0]!.status).toBe('approved');
    await mails(['seller_identity_approved'], 'the ID approved');
    await s.reload(); await expect(card(s).getByRole('heading', { name: /^The price is settled/ })).toBeVisible(); await look(s, '10-settled');

    // 11. Finance sends the money at the bank and records it: the certificate follows by itself
    await fin.goto('/staff/payouts');
    await pay.getByRole('button', { name: 'Checked: ready to send' }).click();
    await pay.getByPlaceholder('Bank reference').fill(`CA${run.toUpperCase()}`); await pay.getByRole('button', { name: 'Mark as sent' }).click();
    await expect.poll(async () => (await row()).status).toBe('paid_out');
    expect(payout.amount_cents).toBe((await row()).final_cents);
    await mails(['payout_sent', 'data_wipe_certificate'], 'paid');
    await s.reload();
    await expect(card(s).getByRole('heading', { name: /^You have been paid \$/ })).toBeVisible();
    await look(s, '11-paid');
    const pdf = await s.request.get((await s.getByTestId('certificate-link').getAttribute('href'))!);
    expect(pdf.headers()['content-type']).toBe('application/pdf'); expect(pdf.headers()['x-robots-tag']).toContain('noindex');
    const text = (await pdf.body()).toString('latin1'), code = (await sql`select code from app.wipe_certificate where sale_id = ${id}`)[0]!.code as string;
    expect(text).toContain(code); expect(text).toContain(sale.code as string); expect(text).not.toContain(NAME);
    expect(text, 'only the last four of the IMEI').not.toContain((await sql`select imei from app.sale_device where id = ${device}`)[0]!.imei as string);

    // 12. anyone can check the code, and learns nothing about the seller
    const other = await person();
    await other.goto(`/certificate/${code}`);
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('This certificate is genuine');
    await expect(other.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
    const main = await other.locator('main').textContent();
    for (const x of [NAME, EMAIL, sale.code as string]) expect(main).not.toContain(x);
    await look(other, '12-certificate-check');
    await other.goto('/certificate/0000-0000-0000-0000');
    await expect(other.getByTestId('certificate-unknown')).toBeVisible();
    await it.goto(`/staff/sales/${id}`);
    await expect(it.locator('.pc', { has: it.getByRole('heading', { name: 'Data-wipe certificate' }) })).toContainText(code);
    await shot(it, '13-staff-paid');
    // the same page on a phone in the workshop: every card inside the screen (the page used to clip them, with no scrollbar)
    await it.setViewportSize({ width: 375, height: 740 });
    expect(await it.locator('.pc').evaluateAll((cs) => cs.filter((c) => c.getBoundingClientRect().right > innerWidth + 1).length), 'cards past the screen edge').toBe(0);
    await shot(it, '13-staff-paid-375');

    // 13. some days later comes the review request: never after a lower price (0033), so this sale gets none; the same sale
    //     paid at its first offer gets it on the next tick
    const tick = async () => { await sql`select app.growth_tick()`; expect((await s.request.post('/api/tick', { headers: { authorization: `Bearer ${process.env.TICK_SECRET}` } })).status()).toBe(200); };
    await sql`update app.sale set paid_at = now() - interval '4 days' where id = ${id}`;
    await tick(); await mails([], 'no review request after a lower price');
    await sql`update app.sale set final_cents = offer_cents where id = ${id}`;
    await tick(); await mails(['review_request'], 'the review request');
    expect((await sql`select count(*)::int n from app.notification_outbox where to_address = ${EMAIL} and status = 'failed'`)[0]!.n, 'every email renders and leaves').toBe(0);
    await s.goto(`/sale/${token}/review`);
    await look(s, '14-review');
  } finally { for (const c of open) await c.close(); await sql.end(); }
});
