// Walks the real app on one booted Simulator and keeps a picture of every screen (native-sim.yml, `screens`).
//   UDID=... DEVICE=duo|iphone|ipad DUOCTL=<path to duoctl> [PART=final] node drive.mjs plan.json shots/
// PART=final leaves the walk through every screen out and does what a picture alone cannot show: typing with the keyboard up, one photo sent, lists, no signal.
// The run fails when a page reported an error, a picture is missing, the app stopped or a page never opened (REQ-120).
// entry.tsx in the app asks this script what to do next and tells it the window, the safe area, the calls and the errors.
import fs from 'node:fs';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import postgres from 'postgres';
const [planFile, out] = process.argv.slice(2), { UDID, DEVICE, DUOCTL, DATABASE_URL, PART } = process.env, plan = JSON.parse(fs.readFileSync(planFile)), run = promisify(execFile);
fs.mkdirSync(out, { recursive: true }); const log = fs.createWriteStream(`${out}/log.txt`, { flags: 'a' }), faults = [], say = (s) => { if (/^(FAULT|ERRORS)/.test(s)) { faults.push(s); console.log(`::error::${DEVICE}: ${s.split('\n').slice(0, 2).join(' ')}`); } console.log(`${new Date().toISOString().slice(11, 19)} ${s}`); log.write(s + '\n'); };
let next = null, id = 0, now = null, calls = [], errors = []; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** A photo of the test database's own files, for the page that sends one. */
const photo = () => { const dir = 'files', f = fs.readdirSync(dir, { recursive: true }).map(String).find((x) => x.endsWith('.type') && fs.readFileSync(`${dir}/${x}`, 'utf8') === 'image/jpeg'); return fs.readFileSync(`${dir}/${f.slice(0, -5)}`); };
http.createServer((q, r) => { if (q.url === '/photo.jpg') { r.setHeader('content-type', 'image/jpeg'); r.end(photo()); return; } let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { now = { ...JSON.parse(b), at: Date.now() }; calls.push(...now.calls); errors.push(...now.errors); r.end(JSON.stringify(next)); }); }).listen(3499);
const until = async (f, ms, what) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(100); } say(`TIMEOUT ${what}`); return false; };
const quiet = async (ms = 26_000 /* as long as the app itself waits for an answer */) => { let n = 0, seen = 0; await until(() => { if (now && now.at !== seen) { seen = now.at; n = now.busy ? 0 : n + 1; } return n >= 3; }, ms, 'still loading'); await wait(350); };
const tell = async (c) => { next = { id: ++id, ...c }; if (await until(() => now?.done === id, 40_000, JSON.stringify(c.path ?? 'sign in'))) deaf = 0; else { say(`FAULT the app did not answer: ${c.path ?? 'sign in'}`);
  // an iPhone Duo whose screen stopped (Jan 1: 80 minutes of it) never comes back by itself: the app is opened once more, then the walk ends
  if (++deaf === 2) { await sim('terminate', UDID, BUNDLE).catch(() => {}); await sim('launch', UDID, BUNDLE).catch(() => {}); await wait(10_000); } else if (deaf > 4) { ended(); say('== stopped: the app no longer answers'); process.exit(1); } } await quiet(); };
const REPORTS = `${process.env.HOME}/Library/Logs/DiagnosticReports`;
/** A crash report of the app is a fault, whatever the pictures show: "the phone is stuck" was a crash twice. */
const ended = () => { for (const f of fs.existsSync(REPORTS) ? fs.readdirSync(REPORTS).filter((x) => /^BuyBack.*\.ips$/.test(x)) : []) say(`FAULT the app crashed: ${f}\n${fs.readFileSync(`${REPORTS}/${f}`, 'utf8').slice(0, 1500)}`); };
const BUNDLE = 'ca.buybackprogram.app', sim = (...a) => run('xcrun', ['simctl', ...a], { timeout: 60_000 });
/** The app still runs; one that stopped is a fault, and is started again so the walk goes on. */
const alive = async (name) => { const l = await sim('spawn', UDID, 'launchctl', 'list').catch(() => null); if (!l || l.stdout.includes(BUNDLE)) return; say(`FAULT the app had stopped at ${name}`); await sim('launch', UDID, BUNDLE).catch(() => {}); await wait(10_000); };
const duo = async (...a) => { for (let n = 0; ; n++) { try { return (await run(DUOCTL, ['-d', UDID, ...a.map(String)], { timeout: 90_000 })).stdout; } catch (e) { if (n === 2) { say(`FAULT duoctl ${a.join(' ')}: ${(e.stderr || e.message).slice(0, 300)}`); return ''; } await wait(1500); } } };
let deaf = 0, display = null, bad = 0, n = 0, before = null, broken = [0, 0], away = false;
const look = async () => { if (DEVICE === 'duo') { const s = JSON.parse((await duo('state')) || '{}'); display = s.displayId ?? display; say(`   duo: hinge ${s.hingeAngle}, ${s.activeScreen} ${s.orientation} ${s.sizePoints}`); } say(`   window ${JSON.stringify(now?.window)}`); };
const shot = async (name, again = 0) => { n++; const f = `${out}/${name.replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{32,}/g, (m) => m.slice(0, 4)).replace(/[^a-z0-9/]+/gi, '_')}.png`; fs.mkdirSync(f.replace(/\/[^/]*$/, ''), { recursive: true });
  await run('xcrun', ['simctl', 'io', UDID, 'screenshot', ...(display ? [`--display=${display}`] : []), f], { timeout: 30_000 }).catch((e) => say(`FAULT picture ${name}: ${e.message.slice(0, 200)}`));
  // the same picture again: a busy Mac has not drawn the new page yet
  const seen = fs.existsSync(f) ? createHash('sha1').update(fs.readFileSync(f)).digest('hex') : null; if (seen && seen === before && again < 3) { n--; await wait(2000); return shot(name, again + 1); } before = seen;
  // the app draws its own words over a page that failed: the walk would call that a page shown
  ['This page did not open', 'No connection'].forEach((w, i) => { const x = now?.broken?.[i] ?? 0; if (x > broken[i] && !(away && i)) say(`FAULT ${name} says "${w}"`); broken[i] = x; });
  if (broken[0] && n < 4) { say('== stopped: the first pages do not open, so the rest would show the same'); process.exit(1); }
  if (errors.length) { bad++; say(`ERRORS ${name}\n   ${[...new Set(errors.splice(0))].slice(0, 4).join('\n   ')}`); } await alive(name); };
/** The films: one real job per role at a pace a person can follow; the roles that mostly read go through their pages. */
const JOBS = {
  seller: [{ path: '/' }, { press: 'iPhone' }, { press: 'iPhone 13' }, { press: '128GB' }, { press: 'Unlocked' }, { press: 'Good' }, { press: 'Get my price' }, { read: true }, { path: () => plan.seller.paths.find((p) => /^\/sale\/[^/]+$/.test(p)) },
    { field: 'Full legal name (this is your signature)', text: 'Avery Example' }, { field: 'Street address', text: '100 Example Street' }, { field: 'City', text: 'Toronto' }, { field: 'Postal code', text: 'M5V 2T6' }, { tick: true }, { press: '~and sign' }, { wait: 3000 }, { path: () => `/account/sales/${plan.film.photo}` }, { press: 'Choose photos' }, { wait: 6000 }, { read: true }],
  sales: [{ path: '/staff' }, { read: true }, { path: '/staff/leads' }, { path: () => plan.sales.paths.find((p) => /^\/staff\/leads\/./.test(p)) }, { press: 'Claim this lead' }, { wait: 2000 }, { field: 'Note', text: 'They want to drop it off on Friday.' }, { press: 'Save' }, { wait: 2000 }, { path: () => plan.sales.paths.find((p) => /^\/staff\/inbox\?c=/.test(p)) }, { field: 'Answer in the chat', text: 'Yes, we are open today.' }, { press: 'Send' }, { wait: 2500 },
    { path: '/staff/sales' }, { press: 'Walk-in sale' }, { field: "Seller's full name", text: 'Robin Example' }, { field: 'Email address', text: 'robin@example.test' }, { press: 'Model' }, { press: 'iPhone 13' }, { press: 'Start the sale' }, { wait: 3000 }],
  intake: [{ path: '/staff/intake' }, { read: true }, { path: () => `/staff/sales/${plan.film.received}` }, { read: true }, { press: 'Test this device' }, { wait: 1500 }, { field: 'IMEI (dial *#06#)', text: '490154203237518' }, { press: 'Save' }, { wait: 2000 }, { press: 'Choose photos' }, { wait: 6000 }, { press: 'Next check' }, { wait: 2500 }],
  finance: ['/staff/payouts', '/staff/identity', '/staff/accounting', '/staff/risk'].flatMap((path) => [{ path }, { read: true }]), admin: ['/admin', '/admin/kpis', '/admin/staff-access', '/admin/settings'].flatMap((path) => [{ path }, { read: true }]), investor: ['/investor', '/investor/documents', '/investor/updates'].flatMap((path) => [{ path }, { read: true }])
};
async function film(role) { fs.mkdirSync(`${out}/video`, { recursive: true }); const f = `${out}/video/${role}.mp4`; let why = ''; rate(); await tell({ store: plan[role].store }); const p = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', ...(display ? [`--display=${display}`] : []), '--codec', 'h264', '--force', f], { stdio: ['ignore', 'ignore', 'pipe'] }), gone = new Promise((ok) => { p.once('exit', ok); }); p.stderr.on('data', (d) => { why += d; }); await wait(2000);
  for (const { path, wait: rest, ...step } of JOBS[role]) { if (path) { await tell({ path: typeof path === 'function' ? path() : path }); await wait(1800); } else if (rest) await wait(rest); else { await tell({ film: step }); if (now?.said) say(`FAULT film of ${role}: ${now.said}`); await wait(700); } }
  await wait(4000); // the recorder is behind on a busy Mac: without this the last steps are not in the film
  if (role === 'intake' && db) { const [x] = await db.unsafe(`select count(*) n from app.document where sale_id='${plan.film.received}' and kind='intake_photo' and created_at > now() - interval '3 minutes'`); if (!Number(x.n)) say('FAULT film of intake: the photo did not reach the site'); }
  if (role === 'seller' && db) { const [x] = await db.unsafe(`select count(*) n from app.agreement a join app.sale s on s.id=a.sale_id where s.token='${plan.seller.paths.find((q) => /^\/sale\/[^/]+$/.test(q)).slice(6)}'`); if (!Number(x.n)) say('FAULT film of seller: the offer was not signed'); }
  p.kill('SIGINT'); await Promise.race([gone, wait(20_000)]); if (!fs.existsSync(f)) say(`FAULT no video of ${role}: ${why.trim().slice(-300)}`); }
const films = async () => { say('== video'); for (const role of Object.keys(JOBS)) await film(role); };
const db = DATABASE_URL ? postgres(DATABASE_URL, { max: 1, onnotice() {} }) : null, rate = () => { db?.unsafe('delete from app.rate_limit_hits').catch(() => { /* the next one tries again */ }); };
const slug = (p) => (p === '/' ? 'home' : p.slice(1).replaceAll('/', '_').slice(0, 60));
async function walk(pose, core) { say(`== ${pose}`); await look(); for (const [role, r] of Object.entries(plan).filter(([, x]) => x.paths)) { rate(); await tell({ store: r.store }); await shot(`${pose}/${role}-0-start`); let k = 0; for (const p of core ? r.core : r.paths) { if (k++ % 8 === 0) { rate(); if (k > 1) await tell({ store: r.store }); } await tell({ path: p }); /* pictures and map files load outside the app's own calls */ await wait(/live-map/.test(p) ? 5000 : /shop|sale/.test(p) ? 800 : 0); await shot(`${pose}/${role}-${slug(p)}`); } } }
/** The Lock Screen card outside the app (REQ-120): the seller's sale in progress starts it, then another app is in front and the Dynamic Island (on an iPad the
 *  status bar) shows it. A picture for a person to look at: nothing on a Simulator can add the widget to the Home Screen or read the island. */
const outside = async (name) => { rate(); await tell({ store: plan.seller.store }); await tell({ path: '/account' }); await wait(3000); await sim('launch', UDID, 'com.apple.Preferences').catch((e) => say(`FAULT Settings did not open: ${e.message.slice(0, 120)}`)); await wait(4000); await shot(`outside/${name}`); await sim('launch', UDID, BUNDLE); await wait(2000); };
/** What only a running app can show, in light and in dark: on the iPhone, and on the iPhone Duo while it is open. */
async function final() {
  const said = async (c) => { await tell(c); return now?.said; };
  const mine = plan.film.photo, sent = async () => Number((await db.unsafe(`select count(*) n from app.document where sale_id='${mine}' and kind='device_photo'`))[0].n);
  const chat = plan.sales.paths.find((p) => /^\/staff\/inbox\?c=/.test(p));
  const keys = async (name, text, docked = false) => { const s = await said({ type: text }); await shot(name); if (!s?.field) return say(`FAULT ${name}: nothing was typed`); const end = Math.round(s.field.y + s.field.height), k = s.keys === null ? null : Math.round(s.keys);
    say(`KEYS ${name}: "${s.label}" ends at ${end}, the keyboard starts at ${k}`); if (k === null) say(`FAULT ${name}: the keyboard did not come`); else if (end > k) say(`FAULT ${name}: the keyboard covers the field`); else if (docked && k - end > 60) say(`FAULT ${name}: ${k - end} empty points between the field and the keyboard`); };
  for (const look of ['light', 'dark']) {
    await ui('appearance', look); say(`== ${look}`); rate(); await tell({ store: plan.anon.store }); await tell({ path: '/contact' }); await keys(`${look}/1-contact-form`, 'A question about two phones'); await tell({ closeKeys: true });
    await tell({ path: '/app/chat' }); await keys(`${look}/2-live-chat`, 'What is my iPhone 13 worth?', true); const no = await said({ press: 'Send' }); if (no) say(`FAULT live chat: ${no}`); await wait(700); await shot(`${look}/2b-live-chat-ai-question`); await said({ press: 'Allow and send' }); /* asked once: the second look has no question */ await wait(3000); await shot(`${look}/3-live-chat-answered`); await tell({ closeKeys: true }); await shot(`${look}/4-live-chat-keyboard-gone`);
    rate(); await tell({ store: plan.seller.store }); await tell({ path: '/account/profile' }); await keys(`${look}/5-profile-form`, 'Avery'); await tell({ closeKeys: true });
    const had = await sent(); await tell({ path: `/account/sales/${mine}` }); await shot(`${look}/6-sale-before-photo`); const shut = await said({ press: 'Choose photos' }); if (shut) say(`FAULT photo: ${shut}`);
    let there = false; for (let t = 0; t < 45 && !there; t++) { await wait(1000); there = (await sent()) > had; } say(there ? `PHOTO ${look}: the site has it` : `FAULT ${look}: the photo did not reach the site in 45 seconds`); await quiet(); await shot(`${look}/7-sale-after-photo`);
    // no signal: a page opened before opens again with its line, and says when it was read
    await tell({ store: plan.seller.store }); await tell({ path: `/account/sales/${mine}` }); await wait(1500); await tell({ offline: true }); away = true; await tell({ path: `/account/sales/${mine}` }); await wait(1500); await shot(`${look}/8-no-signal`);
    if (!(await said({ words: 'Weak or no signal' }))) say(`FAULT ${look}: a page opened before does not open with no signal`); await tell({ offline: false }); await tell({ store: plan.seller.store }); away = false;
    rate(); await tell({ store: plan.sales.store }); for (const p of ['/staff/commissions', '/staff/bug-reports', '/staff/reviews', '/staff/business', chat]) { await tell({ path: p }); await wait(800); await shot(`${look}/9-list-${slug(p)}`); }
    await keys(`${look}/a-staff-chat-reply`, 'Yes, we are open today.'); await tell({ closeKeys: true });
    await tell({ store: plan.sales.store }); await tell({ path: '/staff/sales' }); const walk = await said({ press: 'Walk-in sale' }); if (walk) say(`FAULT walk-in: ${walk}`); await wait(1200); await shot(`${look}/b-sheet`); await keys(`${look}/c-sheet-form`, '+15555550134'); await tell({ closeKeys: true });
  }
  await ui('appearance', 'light');
  // large words: a tab's name stands whole beside its buttons
  await ui('content_size', 'accessibility-medium'); for (const [role, path] of [['admin', '/admin'], ['finance', '/staff/payouts'], ['intake', '/staff/intake']]) { rate(); await tell({ store: plan[role].store }); await shot(`large-text/${role}-start`); await tell({ path }); await shot(`large-text/${role}-tab`); } await ui('content_size', 'large');
  // only the iPhone Duo has a finger here (duoctl): a pull at the top of a list reads it again. Past 150 points and held, it opens the actions instead (kit pull-actions)
  if (DEVICE === 'duo') { let got = 0; for (let t = 0; t < 2 && !got; t++) { await tell({ store: plan.sales.store }); await tell({ path: '/staff/sales' }); calls = []; await duo('swipe', now.window.w / 3, 300, now.window.w / 3, 420, '--duration', 0.8); await quiet(); got = calls.filter((c) => /\/staff\/sale-desk\?/.test(c)).length; } await shot('pull'); say(got ? `PULL: ${got} reads` : 'FAULT pulling a list down does not read it again'); }
  await films(); // before the folding: a hinge that sticks must not cost the films
  // folded: the long boxes again, and a list with a page beside it that folds and opens
  if (DEVICE === 'duo') {
    await tell({ store: plan.sales.store }); await tell({ path: '/staff/sales' }); await shot('fold/1-list-open'); await duo('close'); await wait(1500); await look(); await shot('fold/2-list-folded');
    await tell({ store: plan.anon.store }); await tell({ path: '/contact' }); await keys('fold/3-contact-form', 'A question about two phones'); await tell({ closeKeys: true });
    await tell({ store: plan.sales.store }); await tell({ path: chat }); await keys('fold/4-staff-chat-reply', 'Yes, we are open today.'); await tell({ closeKeys: true });
    await tell({ path: plan.sales.paths.find((p) => /^\/staff\/sales\/./.test(p)) }); // Dec 26 and Jan 1: this page open, the phone opened, folded and opened again ended the app (kit 0.121.13). Words typed in it must live through each fold
    const words = 'The box has a small dent'; await keys('fold/5-sale-folded', words); await tell({ closeKeys: true });
    for (const [k, name] of [['open', '6-sale-open'], ['close', '7-sale-folded-again'], ['open', '8-sale-open-again'], ['close', '9-sale-folded-last'], ['open', 'a-sale-open-last']]) { await duo(k); await wait(1500); await look(); await shot(`fold/${name}`); if (!(await said({ holds: words }))) say(`FAULT fold/${name}: what was typed in the page is gone`); }
  }
}
const ui = async (what, v) => { await run('xcrun', ['simctl', 'ui', UDID, what, v]); await wait(1500); };

// the phone's own keyboard, without its first-time lesson
for (const k of ['DidShowContinuousPathIntroduction', 'DidShowGestureKeyboardIntroduction']) await sim('spawn', UDID, 'defaults', 'write', 'com.apple.keyboard.preferences', k, '-bool', 'true').catch(() => {});
if (!(await until(() => now, 25 * 60_000, 'the app never asked for work'))) process.exit(1);
await quiet(60_000);
// the site's first answer of each kind loads its code (1.5 seconds here, over 25 on a busy Mac, where the app rightly said "No connection"): asked once before the app asks
for (const path of plan.anon.paths) await fetch(`http://localhost:3400/api/m/v1/page?path=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(90_000) }).catch((e) => say(`the site was slow with ${path}: ${e.message}`));
await sim('status_bar', UDID, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100').catch((e) => say(`status bar left as it is: ${e.message.slice(0, 120)}`));
if (PART === 'final') { if (DEVICE === 'duo') { await duo('open'); await wait(1500); await duo('rotate', 'landscape'); await wait(1500); } await look(); await final(); }
else if (DEVICE === 'duo') {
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
  await walk('closed'); await outside('closed'); await duo('open'); await wait(1500); await outside('open'); await duo('rotate', 'landscape'); await wait(1500); await walk('open-wide'); await films();
  await duo('rotate', 'portrait'); await wait(1500); await walk('open-tall', true); await duo('rotate', 'landscape'); await duo('half'); await wait(1500); await walk('half', true);
  await duo('open'); await ui('appearance', 'dark'); await walk('open-wide-dark', true); await duo('close'); await wait(1500); await walk('closed-dark', true);
  await ui('appearance', 'light'); await ui('content_size', 'accessibility-medium'); await walk('closed-large-text', true); await duo('open'); await wait(1500); await walk('open-wide-large-text', true);
} else { await walk('light'); await outside('light'); await films(); await ui('appearance', 'dark'); await walk('dark', true); await ui('appearance', 'light'); await ui('content_size', 'accessibility-medium'); await walk('large-text', true); }
ended();
say(`== done: ${n} pictures, ${bad} with errors, ${faults.length} faults`);
process.exit(faults.length ? 1 : 0);
