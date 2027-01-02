import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';
import { createHash, randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { STAFF_NOTES } from '../../src/features/whats-new/notes';
import { cookieName, newSession, seal } from '@almash/kit/src/sso/session.ts';

export const db = () => postgres(process.env.SMOKE_PGURL ?? process.env.DATABASE_URL ?? '', { max: 1, onnotice: () => undefined });
const run = Date.now().toString(36);

/** No WCAG 2.1 A or AA violation on the page as it stands (finite entrance animations are let finish first;
 *  one inside a closed details is not on the screen, and the browser never ends it). */
export async function axe(page: Page, name: string) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity && (a.effect as KeyframeEffect).target?.checkVisibility()).map((a) => a.finished.catch(() => null))));
  // the title is checked by itself, with a wait: when a live page reads itself again the framework takes the title out and puts it back about
  // 4 ms later (measured), and axe looks once
  await expect(page, `the title on ${name}`).toHaveTitle(/\S/);
  const r = await new AxeBuilder({ page }).disableRules(['document-title']).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0]?.target.join(' ')})`), `axe on ${name}`).toEqual([]);
}

/** No sideways scroll at this width, and exactly one h1. */
export async function shape(page: Page, name: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `sideways scroll on ${name}`).toBeLessThanOrEqual(1);
  await expect(page.locator('h1'), `one h1 on ${name}`).toHaveCount(1);
}

/** The cookie notice is already answered (essential only) before the page loads. Clicking it away raced the axe check: the bar
 *  fades in when React starts, and axe could measure its text half faded (a contrast failure that came and went). */
export async function noNotice(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem('bb_consent', 'essential'); } catch { /* no storage on this page */ } });
}

/** A staff session cookie for one role (the person is made in the database, the cookie is sealed like the hub's). */
export async function staffCookie(role: 'admin' | 'sales' | 'intake' | 'finance'): Promise<string> {
  const sql = db();
  try {
    const id = (await sql`select md5(${`e2e:${role}:${run}`})::uuid id`)[0]!.id as string;
    await sql`select app.staff_sign_in(${sql.json({ id, email: `e2e-${role}-${run}@example.test`, name: `E2E ${role}`, role, sid: `e2e-${role}-${run}` })})`;
    // each run makes its own people: without this a new lead is the turn of somebody of an earlier run (0182, lead-waves.spec.ts switches it on)
    await sql`update app.setting set value = '0'::jsonb where key = 'lead_turn_minutes'`;
    const now = Math.floor(Date.now() / 1000);
    return `${cookieName('buyback')}=${await seal(newSession({ sid: `e2e-${role}-${run}`, sub: id, role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), process.env.SESSION_SECRET ?? '')}`;
  } finally { await sql.end(); }
}

/** This run's person of a role has read every What's new note. */
export async function newsRead(role: string): Promise<void> {
  const sql = db();
  try { for (const n of STAFF_NOTES) await sql`insert into app.staff_release_seen (staff_id, release) select id, ${n.release} from app.staff where email = ${`e2e-${role}-${run}@example.test`} on conflict do nothing`; } finally { await sql.end(); }
}

/** A seller with one sale, and their account cookie. */
let sellers = 0;
export async function sellerWithSale(): Promise<{ cookie: string; saleId: string; code: string }> {
  const sql = db(), email = `e2e-seller-${run}-${++sellers}@example.test`;
  try {
    const sellerId = (await sql`insert into app.seller (email, name) values (${email}, 'Avery Example') returning id`)[0]!.id as string;
    const s = (await sql`insert into app.sale (code, title, offer_cents, status, seller_id, expires_at, offered_at, contact) values (app.sale_code(), 'iPhone 13', 30500, 'offered', ${sellerId}, now() + interval '5 days', now(), ${sql.json({ name: 'Avery Example', email })}) returning id, code`)[0]!;
    const raw = randomBytes(32).toString('base64url');
    await sql`select app.seller_session_open(${sellerId}, ${createHash('sha256').update(raw).digest('hex')}, 'e2e')`;
    return { cookie: `bb_seller=${raw}`, saleId: s.id as string, code: s.code as string };
  } finally { await sql.end(); }
}

/** A picture of a made-up ID card that can be read: a photo that is too small, dark or blurred is asked for again. */
export async function idCard(name: string): Promise<Buffer> {
  const words = ['SAMPLE CARD', name, '1 Example St, Toronto', 'Not a real document'].map((t, i) => `<text x="60" y="${150 + i * 130}" font-size="64">${t}</text>`).join('');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760"><rect width="1200" height="760" fill="#cfd8e3"/>${words}</svg>`)).jpeg().toBuffer();
}
