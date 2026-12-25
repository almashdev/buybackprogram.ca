import { expect, test } from '@playwright/test';
import { axe, db, newsRead, noNotice, shape, staffCookie } from './helpers';

// 0126: Good to go or Not yet at the bench, and an ID that comes back with the one thing to fix and goes on by itself.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const cookie = (v: string) => { const i = v.indexOf('='); return { name: v.slice(0, i), value: v.slice(i + 1), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }; };
async function sale(status: string) {
  const sql = db();
  try {
    const seller = (await sql`insert into app.seller (email, name, payout_method, payout_detail) values (${`e2e-ready-${Math.random().toString(36).slice(2)}@example.test`}, 'Robin Example', 'etransfer', 'pay@example.test') returning id`)[0]!.id as string;
    const s = (await sql`insert into app.sale (code, title, offer_cents, final_cents, status, seller_id, expires_at, offered_at, accepted_at, received_at, contact) values (app.sale_code(), 'MacBook Air', 30500, ${status === 'inspected' ? 30500 : null}, ${status}, ${seller}, now() + interval '5 days', now(), now(), now(), ${sql.json({ name: 'Robin Example', email: 'e2e-ready@example.test' })}) returning id, token, code`)[0]!;
    await sql`insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) values (${s.id}, 1, 'MacBook Air', 'good', 30500)`;
    await sql`insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) values (${s.id}, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Robin Example', '{}')`;
    return { id: s.id as string, token: s.token as string, code: s.code as string, seller };
  } finally { await sql.end(); }
}

test('a sale on the bench says Not yet, with what is missing and its button', async ({ page }) => {
  const s = await sale('received'), w = page.viewportSize()!.width; await noNotice(page); await page.context().addCookies([cookie(await staffCookie('intake'))]);
  await newsRead('intake');
  await page.goto(`/staff/sales/${s.id}`);
  const list = page.locator('.gtg');
  await expect(list).toContainText('Not yet'); await expect(list).toContainText('2 things are left before finishing the inspection.');
  await expect(list.getByRole('link', { name: 'Add photos: Inspection photos' })).toHaveAttribute('href', '#photos');
  await axe(page, 'a sale that is not ready'); await shape(page, 'a sale that is not ready');
  await page.screenshot({ path: `test-results/ready-sale-${w}.png` });
  await page.goto('/staff/intake');
  await expect(page.getByRole('row').filter({ hasText: s.code })).toContainText('Device tested and graded, Inspection photos');
  await axe(page, 'the Intake board'); await shape(page, 'the Intake board');
  await page.screenshot({ path: `test-results/ready-intake-${w}.png`, fullPage: true });
});

test('Finance names the one thing to fix, the seller sends it, and the check goes on by itself', async ({ page, browser }) => {
  const s = await sale('inspected'), w = page.viewportSize()!.width, sql = db();
  try {
    await sql`select app.document_add(${sql.json({ kind: 'id_front', sale_id: s.id, key: `id/2026/12/e2e-${w}-${Date.now()}.png`, content_type: 'image/png', bytes: 70, sha256: 'aa' })})`;
    await noNotice(page); await page.context().addCookies([cookie(await staffCookie('finance'))]); await newsRead('finance');
    await page.goto('/staff/identity');
    const card = page.locator('section.pc').filter({ hasText: s.code });
    await card.getByLabel('What is the one thing to fix?').selectOption({ label: 'The back is needed' });
    await card.getByText('What the seller reads').click();
    await axe(page, 'ID checks'); await shape(page, 'ID checks');
    await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/ready-id-${w}.png` });
    await card.getByRole('button', { name: 'Ask for a new picture' }).click();
    await expect.poll(async () => (await sql`select status from app.identity_check where sale_id = ${s.id}`)[0]!.status).toBe('rejected');
    const own = await browser.newContext({ viewport: page.viewportSize()!, baseURL: test.info().project.use.baseURL }), seller = await own.newPage(); await noNotice(seller);
    await seller.goto(`/sale/${s.token}`);
    const id = seller.locator('#your-id');
    await expect(id).toContainText('One thing to fix on your ID'); await expect(id).toContainText('We also need the back of the ID'); await expect(id).toContainText('The back of your ID');
    await axe(seller, 'the ID to fix'); await shape(seller, 'the ID to fix');
    await id.scrollIntoViewIfNeeded(); await seller.screenshot({ path: `test-results/ready-seller-${w}.png` });
    await seller.getByTestId('id-photo-input').setInputFiles({ name: 'back.png', mimeType: 'image/png', buffer: PNG });
    await expect.poll(async () => (await sql`select count(*)::int n from app.identity_check where sale_id = ${s.id} and status = 'pending'`)[0]!.n).toBe(1);
    await expect(seller.getByText('Your ID is with us for review.')).toBeVisible();
    await own.close();
    await page.goto('/staff/identity');
    await expect(page.locator('section.pc').filter({ hasText: s.code })).toContainText('You asked: The front is fine.');
  } finally { await sql.end(); }
});
