#!/usr/bin/env node
// Guide screenshot upkeep (the guides job after a release, or by hand): takes the due screenshots of the pages the
// guides show, as Admin with a signed session, at 1280 wide, into docs/guides/shots/<portal>/<section>.png, and reports
// each result to the database (which keeps the retry ladder). It uses the Playwright already installed for e2e and
// never installs a browser; without one it says so and stops.
//   UPKEEP_BASE=https://buybackprogram.ca DATABASE_URL=... SESSION_SECRET=... node scripts/guide-upkeep.mjs [--limit=30]
import { mkdir } from 'node:fs/promises';
import postgres from 'postgres';
import { cookieName, newSession, seal } from '../packages/kit/src/sso/session.ts';

const e = process.env;
const base = (e.UPKEEP_BASE ?? 'http://localhost:3107').replace(/\/$/, '');
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? 30);
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('Playwright is not installed here; nothing taken.'); process.exit(0); }
const sql = postgres(e.DATABASE_URL, { max: 1, onnotice: () => undefined });
await sql`select app.guide_shots_sync()`;
const due = (await sql`select app.guide_shots_take(${limit}) j`)[0].j;
if (!due.length) { console.log('No screenshots due.'); await sql.end(); process.exit(0); }
const id = (await sql`select md5('guide-upkeep')::uuid id`)[0].id;
await sql`select app.staff_sign_in(${sql.json({ id, email: 'guide-upkeep@example.test', name: 'Guide upkeep', role: 'admin', sid: 'guide-upkeep' })})`;
const now = Math.floor(Date.now() / 1000);
const value = await seal(newSession({ sid: `guide-upkeep-${now}`, sub: id, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 1 }), e.SESSION_SECRET);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addCookies([{ name: cookieName('buyback'), value, url: base }]);
const page = await ctx.newPage();
let ok = 0, failed = 0;
for (const s of due) {
  const out = `docs/guides/shots/${s.portal}/${s.section}${s.path.replace(/\//g, '_')}.png`;
  try {
    const r = await page.goto(base + s.path, { waitUntil: 'networkidle', timeout: 30_000 });
    if (!r || r.status() !== 200) throw new Error(`answered ${r?.status() ?? 'nothing'}`);
    await mkdir(`docs/guides/shots/${s.portal}`, { recursive: true });
    await page.screenshot({ path: out, fullPage: false });
    await sql`select app.guide_shot_result(${sql.json({ portal: s.portal, section: s.section, path: s.path, ok: true })})`; ok++;
  } catch (err) {
    await sql`select app.guide_shot_result(${sql.json({ portal: s.portal, section: s.section, path: s.path, ok: false, error: String(err instanceof Error ? err.message : err).slice(0, 300) })})`; failed++;
  }
}
await browser.close(); await sql.end();
console.log(`guide screenshots: ${ok} taken, ${failed} failed (they retry on the ladder)`);
