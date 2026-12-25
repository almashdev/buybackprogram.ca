// Walks the real app on one booted Simulator and keeps a picture of every screen (native-sim.yml, `screens`).
//   UDID=... DEVICE=duo|iphone|ipad DUOCTL=<path to duoctl> node drive.mjs plan.json shots/
// entry.tsx in the app asks this script what to do next and tells it the window, the safe area, the calls and the errors.
import fs from 'node:fs';
import http from 'node:http';
import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const [planFile, out] = process.argv.slice(2), { UDID, DEVICE, DUOCTL, DATABASE_URL } = process.env, plan = JSON.parse(fs.readFileSync(planFile)), run = promisify(execFile);
fs.mkdirSync(out, { recursive: true }); const log = fs.createWriteStream(`${out}/log.txt`, { flags: 'a' }), say = (s) => { console.log(`${new Date().toISOString().slice(11, 19)} ${s}`); log.write(s + '\n'); };
let next = null, id = 0, now = null, calls = [], errors = []; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { now = { ...JSON.parse(b), at: Date.now() }; calls.push(...now.calls); errors.push(...now.errors); r.end(JSON.stringify(next)); }); }).listen(3499);
const until = async (f, ms, what) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(100); } say(`TIMEOUT ${what}`); return false; };
const quiet = async (ms = 12_000) => { let n = 0, seen = 0; await until(() => { if (now && now.at !== seen) { seen = now.at; n = now.busy ? 0 : n + 1; } return n >= 3; }, ms, 'still loading'); await wait(350); };
const tell = async (c) => { next = { id: ++id, ...c }; await until(() => now?.done === id, 20_000, JSON.stringify(c.path ?? 'sign in')); await quiet(); };
const duo = async (...a) => { for (let n = 0; ; n++) { try { return (await run(DUOCTL, ['-d', UDID, ...a.map(String)], { timeout: 90_000 })).stdout; } catch (e) { if (n === 2) { say(`FAULT duoctl ${a.join(' ')}: ${(e.stderr || e.message).slice(0, 300)}`); return ''; } await wait(1500); } } };
let display = null, bad = 0, n = 0;
const look = async () => { if (DEVICE === 'duo') { const s = JSON.parse((await duo('state')) || '{}'); display = s.displayId ?? display; say(`   duo: hinge ${s.hingeAngle}, ${s.activeScreen} ${s.orientation} ${s.sizePoints}`); } say(`   window ${JSON.stringify(now?.window)}`); };
const shot = async (name) => { n++; const f = `${out}/${name.replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{32,}/g, (m) => m.slice(0, 4)).replace(/[^a-z0-9/]+/gi, '_')}.png`; fs.mkdirSync(f.replace(/\/[^/]*$/, ''), { recursive: true });
  await run('xcrun', ['simctl', 'io', UDID, 'screenshot', ...(display ? [`--display=${display}`] : []), f], { timeout: 30_000 }).catch((e) => say(`FAULT picture ${name}: ${e.message.slice(0, 200)}`)); if (errors.length) { bad++; say(`ERRORS ${name}\n   ${[...new Set(errors.splice(0))].slice(0, 4).join('\n   ')}`); } };
const rate = () => { if (DATABASE_URL) try { execFileSync('psql', [DATABASE_URL, '-qc', 'delete from app.rate_limit_hits']); } catch { /* the next one tries again */ } };
const slug = (p) => (p === '/' ? 'home' : p.slice(1).replaceAll('/', '_').slice(0, 60));
async function walk(pose, core) { say(`== ${pose}`); await look(); for (const [role, r] of Object.entries(plan)) { rate(); await tell({ store: r.store }); await shot(`${pose}/${role}-0-start`); let k = 0; for (const p of core ? r.core : r.paths) { if (k++ % 8 === 0) { rate(); if (k > 1) await tell({ store: r.store }); } await tell({ path: p }); await shot(`${pose}/${role}-${slug(p)}`); } } }
const ui = async (what, v) => { await run('xcrun', ['simctl', 'ui', UDID, what, v]); await wait(1500); };

if (!(await until(() => now, 25 * 60_000, 'the app never asked for work'))) process.exit(1);
await quiet(60_000);
if (DEVICE === 'duo') {
  // Folding and touches, on the screen people use most: the same page, scroll place and sheet must still be there.
  await duo('close'); await wait(1500); const sale = plan.sales.paths.find((p) => /^\/staff\/sales\/./.test(p)), at = () => now.window, reads = (re) => calls.splice(0).filter((c) => re.test(c)).length;
  await tell({ store: plan.sales.store }); await look(); const W = at().w - at().insets.right, H = at().h, tab = async (i, of) => { await duo('tap', (W * (i + 0.5)) / of, H - at().insets.bottom - 26); await quiet(); };
  for (let i = 0; i < 5; i++) { await tab(i, 5); await shot(`fold/tab${i}-closed`); await duo('open'); await quiet(); await wait(800); if (!i) await look(); else await duo('state'); const s = JSON.parse((await duo('state')) || '{}'); display = s.displayId ?? display; await shot(`fold/tab${i}-open`); await duo('close'); await quiet(); display = JSON.parse((await duo('state')) || '{}').displayId ?? display; }
  await tell({ store: plan.sales.store }); await tell({ path: '/staff/sales' }); calls = [];
  await duo('swipe', W / 2, 260, W / 2, 370, '--duration', 0.8); await quiet(); say(`PULL at the top: ${reads(/\/staff\/sale-desk\?/)} reads (1 or more is right)`); await shot('fold/pull-top');
  await duo('swipe', W / 2, 560, W / 2, 160, '--duration', 0.3); await duo('swipe', W / 2, 560, W / 2, 160, '--duration', 0.3); await wait(900); calls = []; await shot('fold/scrolled');
  await duo('swipe', W / 2, 260, W / 2, 420, '--duration', 0.8); await quiet(); say(`DRAG halfway down: ${reads(/\/staff\/sale-desk\?/)} reads (0 is right)`);
  for (const [k, name] of [['open', 'open'], ['close', 'closed']]) { await duo(k); await wait(1000); await quiet(); await look(); await shot(`fold/scrolled-${name}`); }
  await duo('tap', 70, at().insets.top + 24); await wait(900); await shot('fold/sheet-closed'); calls = []; await duo('swipe', W / 2, H - 200, W / 2, H - 60, '--duration', 0.8); await quiet(); say(`DRAG in a sheet: ${reads(/\/staff\/sale-desk\?/)} reads (0 is right)`); await shot('fold/sheet-dragged');
  for (const [a, name] of [[['open'], 'open'], [['rotate', 'portrait'], 'open-tall'], [['rotate', 'landscape'], 'open-wide'], [['half'], 'half'], [['close'], 'closed-again']]) { await duo(...a); await wait(1200); await quiet(); await look(); await shot(`fold/sheet-${name}`); }
  await tell({ store: plan.sales.store }); await tell({ path: sale }); await duo('swipe', W / 2, 520, W / 2, 220, '--duration', 0.4); await wait(900);
  for (const [a, name] of [[['close'], '1-closed'], [['open', '--duration', 1.5], '2-open'], [['rotate', 'portrait'], '3-tall'], [['rotate', 'landscape'], '4-wide'], [['half'], '5-half'], [['close', '--duration', 1.5], '6-closed']]) { await duo(...a); await wait(1200); await quiet(); await look(); await shot(`fold/sale-${name}`); }
  await walk('closed'); await duo('open'); await duo('rotate', 'landscape'); await wait(1500); await walk('open-wide');
  await duo('rotate', 'portrait'); await wait(1500); await walk('open-tall', true); await duo('rotate', 'landscape'); await duo('half'); await wait(1500); await walk('half', true);
  await duo('open'); await ui('appearance', 'dark'); await walk('open-wide-dark', true); await duo('close'); await wait(1500); await walk('closed-dark', true);
  await ui('appearance', 'light'); await ui('content_size', 'accessibility-medium'); await walk('closed-large-text', true); await duo('open'); await wait(1500); await walk('open-wide-large-text', true);
} else { await walk('light'); await ui('appearance', 'dark'); await walk('dark', true); await ui('appearance', 'light'); await ui('content_size', 'accessibility-medium'); await walk('large-text', true); }
say(`== done: ${n} pictures, ${bad} with errors`); process.exit(0);
