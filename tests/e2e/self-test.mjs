#!/usr/bin/env node
// Browser end-to-end test of the seller self-test, with fake sensors. It drives the installed Chrome over the DevTools
// protocol (Node's own WebSocket, no test library to install), against a running build and its database:
//   SMOKE_BASE=http://localhost:3107 SMOKE_PGURL=postgresql://... SESSION_SECRET=... node --experimental-strip-types tests/e2e/self-test.mjs
// 1. An Android profile: every sensor API is present (faked), so each test measures and passes by itself.
// 2. An iOS Safari profile: no vibration, battery or NFC API and motion behind a permission tap, so those tests fall back
//    to a question. One test fails and one is skipped, and both show on the seller's sale page.
// 3. The results reach the database, the grade is stored and the seller's email and Intake's alert are queued.
// 4. Layout: every new or changed screen at 320, 375, 768, 1280 and 1440 wide has no sideways scroll and no clipped
//    text. SHOTS_DIR=<folder> also saves a screenshot of each.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { cookieName, newSession, seal } from '@almash/kit/src/sso/session.ts';

const BASE = (process.env.SMOKE_BASE ?? 'http://localhost:3107').replace(/\/$/, '');
const SHOTS = process.env.SHOTS_DIR ?? '';
const sql = postgres(process.env.SMOKE_PGURL ?? process.env.DATABASE_URL, { max: 1, onnotice: () => undefined });
let failed = 0, passed = 0;
const ok = (name, cond, detail = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = Date.now().toString(36);

// ---------------------------------------------------------------- data: two sales with a phone each, and a staff session
const sellerId = (await sql`insert into app.seller (email, name) values (${`e2e-${run}@example.test`}, 'Avery Longname-Example of Mississauga') returning id`)[0].id;
async function sale(tag, type, model) {
  const code = 'BB-' + tag + run.toUpperCase().slice(-5).padStart(5, '0');
  const s = (await sql`insert into app.sale (code, title, offer_cents, status, seller_id, expires_at, offered_at, contact) values (${code}, ${model}, 30500, 'label_sent', ${sellerId}, now() + interval '5 days', now(), ${sql.json({ name: 'Avery Longname-Example', email: `e2e-${run}@example.test` })}) returning id, token, code`)[0];
  const d = (await sql`insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values (${s.id}, 1, (select id from app.device_model where type_id = ${type} order by (slug = 'iphone-13') desc, sort limit 1), ${model}, '128GB', 'good', 30500) returning id`)[0];
  const token = (await sql`select app.self_test_start(${s.id}, '{}'::jsonb) ->> 'token' t`)[0].t;
  return { ...s, title: model, device: d.id, test: token };
}
const android = await sale('A', 'samsung-galaxy', 'Samsung Galaxy S24 Ultra 5G Enterprise Edition'), ios = await sale('I', 'iphone', 'iPhone 13');

// ---------------------------------------------------------------- Chrome over the DevTools protocol
const profile = mkdtempSync(join(tmpdir(), 'bb-e2e-'));
const chrome = spawn(process.env.CHROME_BIN ?? 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('Chrome did not start')), 30_000);
  chrome.stderr.on('data', (c) => { buf += c; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } }); chrome.on('exit', () => rej(new Error('Chrome exited: ' + buf.slice(-300)))); });
const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('no DevTools socket')); });
let seq = 0; const waiting = new Map(); const pageErrors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { const [res, rej] = waiting.get(d.id); waiting.delete(d.id); if (d.error) rej(new Error(d.error.message)); else res(d.result); }
  else if (d.method === 'Runtime.exceptionThrown') pageErrors.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text ?? 'error'); };
const cdp = (method, params = {}, sessionId) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });

// what a phone's browser offers, faked. Camera and microphone are Chrome's own fake devices (a moving picture, a beep).
const FAKES = (kind) => `(() => {
  const ios = ${kind === 'ios'};
  Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
  window.ontouchstart = null;
  const md = navigator.mediaDevices, real = md.getUserMedia.bind(md);
  md.getUserMedia = (c) => real({ audio: !!c.audio, video: !!c.video });
  md.enumerateDevices = async () => [['Back Camera', 'b1'], ['Back Ultra Wide Camera', 'b2'], ['Back Telephoto Camera', 'b3'], ['Front Camera', 'f1']].map(([label, deviceId]) => ({ kind: 'videoinput', label, deviceId, groupId: 'g' }));
  navigator.geolocation.getCurrentPosition = (good) => setTimeout(() => good({ coords: { accuracy: 11.6, latitude: 43.1, longitude: -79.1 } }), 50);
  window.__tilt = (x, y) => window.dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x, y, z: 9 }, rotationRate: { alpha: 1, beta: 1, gamma: 1 } }));
  window.__heading = (h) => window.dispatchEvent(Object.assign(new Event(ios ? 'deviceorientation' : 'deviceorientationabsolute'), ios ? { webkitCompassHeading: h, alpha: 0, absolute: false } : { absolute: true, alpha: 360 - h }));
  if (ios) {
    delete Navigator.prototype.vibrate; delete Navigator.prototype.getBattery; delete window.NDEFReader; delete window.AmbientLightSensor;
    try { delete Navigator.prototype.connection; delete Navigator.prototype.bluetooth; } catch {}
    window.DeviceMotionEvent.requestPermission = async () => { window.__asked = true; return 'granted'; };
    window.DeviceOrientationEvent.requestPermission = async () => 'granted';
  } else {
    Navigator.prototype.vibrate = function (p) { window.__vibrated = p; return true; };
    const b = Object.assign(new EventTarget(), { charging: false, level: 0.62 });
    Navigator.prototype.getBattery = async () => b;
    window.__plug = () => { b.charging = true; b.dispatchEvent(new Event('chargingchange')); };
    window.NDEFReader = class { async scan() { window.__nfc = true; } };
    MediaStreamTrack.prototype.getCapabilities = function () { return { torch: true }; };
    MediaStreamTrack.prototype.applyConstraints = async function (c) { window.__torch = c; };
  }
})();`;

async function openPage(kind, width, height = 760, cookie = '') {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const c = (m, p) => cdp(m, p, sessionId);
  await c('Page.enable'); await c('Runtime.enable'); await c('Network.enable');
  await c('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  await c('Emulation.setTouchEmulationEnabled', { enabled: width < 700, maxTouchPoints: 5 });
  await c('Browser.grantPermissions', { permissions: ['geolocation', 'videoCapture', 'audioCapture', 'sensors'], origin: BASE }).catch(() => undefined);
  if (kind) await c('Page.addScriptToEvaluateOnNewDocument', { source: FAKES(kind) });
  if (cookie) await c('Network.setExtraHTTPHeaders', { headers: { cookie } });
  const js = async (expr) => { const r = await c('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const until = async (expr, ms = 15_000, what = expr) => { const end = Date.now() + ms; for (;;) { if (await js(`!!(${expr})`).catch(() => false)) return true; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(120); } };
  // the cookie notice is answered once (essential only), as a visitor would, so it never covers a test
  const go = async (path) => { await c('Page.navigate', { url: BASE + path }); await until(`document.readyState === 'complete'`); await sleep(350); await js(`document.querySelector('[aria-label="Cookie notice"] [data-testid="cookie-essential"]')?.click()`); await sleep(100); };
  const click = async (sel) => { await until(`document.querySelector(${JSON.stringify(sel)}) && !document.querySelector(${JSON.stringify(sel)}).disabled`, 15_000, sel); await js(`document.querySelector(${JSON.stringify(sel)}).click()`); };
  const resize = (w, h = 900) => c('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  const shot = async (name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); const { data } = await c('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
  return { c, js, until, go, click, resize, shot, close: () => cdp('Target.closeTarget', { targetId }) };
}

// no sideways scroll, and no text cut off inside its own box
const LAYOUT = `(() => {
  const w = document.documentElement.clientWidth, bad = [];
  if (document.documentElement.scrollWidth > w + 1) bad.push('page scrolls sideways: ' + document.documentElement.scrollWidth + ' > ' + w);
  for (const el of document.querySelectorAll('main h1, main h2, main p, main li, main button, main a, main label, main summary, main dd, main dt, .pb, .pc h2, .ph h1')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.position === 'fixed' || el.closest('.sr-only, .pscroll, [aria-hidden="true"]')) continue;
    if (r.right > w + 1 || r.left < -1) bad.push('outside the screen: ' + (el.textContent || '').trim().slice(0, 40));
    else if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== 'visible') bad.push('clipped: ' + (el.textContent || '').trim().slice(0, 40));
  }
  return bad.slice(0, 5);
})()`;
const WIDTHS = [320, 375, 768, 1280, 1440];
async function layout(p, name) {
  for (const w of WIDTHS) { await p.resize(w); await sleep(150); const bad = await p.js(LAYOUT); ok(`${name} fits at ${w}px`, bad.length === 0, bad.join(' | ')); await p.shot(`${name}-${w}`); }
}

// ---------------------------------------------------------------- how each test is passed with the fakes
const touchSweep = async (p) => {
  const box = await p.js(`(() => { const r = document.querySelector('[data-testid="touch-grid"]').getBoundingClientRect(); return { w: r.width, h: r.height }; })()`);
  for (let row = 0; row < 10; row++) {
    const y = Math.round((row + 0.5) * box.h / 10), xs = [0, 1, 2, 3, 4, 5].map((col) => Math.round((col + 0.5) * box.w / 6));
    await p.c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: xs[0], y }] });
    for (const x of xs.slice(1)) await p.c('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await p.c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
};
const STEPS = {
  touch_grid: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="touch-grid"]')`); if (process.env.E2E_OLD_BUILD) await p.js(`document.querySelector('[data-testid="touch-grid"]').style.zIndex = '2147483000'`); await touchSweep(p);
    if (process.env.E2E_DEBUG) console.log('touch cells filled:', await p.js(`[...document.querySelectorAll('[data-cell]')].filter((c) => c.style.background.includes('245')).length`), await p.js(`JSON.stringify(document.querySelector('[data-testid="touch-grid"]')?.getBoundingClientRect())`)); },
  multi_touch: async (p) => { await p.until(`document.querySelector('[data-testid="multi-touch"]')`); const r = await p.js(`(() => { const el = document.querySelector('[data-testid="multi-touch"]'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; })()`);
    await p.c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [0, 1, 2, 3, 4].map((i) => ({ x: Math.round(r.x + i * 40), y: Math.round(r.y), id: i })) }); await p.c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    if (process.env.E2E_DEBUG) { await sleep(500); console.log('at point:', await p.js(`(() => { const e = document.elementFromPoint(${Math.round(r.x)}, ${Math.round(r.y)}); return e ? e.tagName + '.' + e.className + ' in ' + (e.closest('[data-testid]')?.dataset.testid ?? e.closest('footer,nav,aside,header')?.tagName) : 'none'; })()`)); console.log('multi-touch:', JSON.stringify(r), await p.js(`document.querySelector('[data-testid="multi-touch"]')?.textContent + ' / ' + (document.querySelector('[data-testid="error"]')?.textContent ?? '') + ' / ' + window.innerHeight`)); } },
  dead_pixels: async (p) => { await p.click('[data-testid="start"]'); for (let i = 0; i < 5; i++) { await p.click('[data-testid="colour"]'); await sleep(60); } await p.click('[data-testid="yes"]'); },
  burn_in: async (p) => { await p.click('[data-testid="start"]'); for (let i = 0; i < 2; i++) { await p.click('[data-testid="colour"]'); await sleep(60); } await p.click('[data-testid="choice-none"]'); },
  brightness: (p) => p.click('[data-testid="yes"]'),
  speaker: async (p) => { await p.click('[data-testid="start"]'); await p.click('[data-testid="yes"]'); },
  earpiece: (p) => p.click('[data-testid="yes"]'),
  mic: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="peak"]')`, 20_000); ok('the microphone test hears the (fake) microphone', (await p.js(`document.querySelector('[data-testid="peak"]').textContent`)).includes('heard you')); await p.click('[data-testid="yes"]'); },
  video_mic: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="peak"]')`, 20_000); await p.click('[data-testid="yes"]'); },
  headphone: (p) => p.click('[data-testid="choice-works"]'),
  camera_back: async (p) => { await p.click('[data-testid="start"]'); const seen = [];
    for (let i = 0; i < 3; i++) { await p.until(`document.querySelector('[data-testid="lens"]')?.textContent.includes('(${i + 1} of 3)') && !document.querySelector('[data-testid="yes"]').disabled`, 20_000, `lens ${i + 1}`); seen.push(await p.js(`document.querySelector('[data-testid="lens"]').textContent`)); await p.click('[data-testid="yes"]'); }
    ok('each back lens is opened by name: main, ultra wide, telephoto', /Main lens/.test(seen[0]) && /Ultra wide/.test(seen[1]) && /Telephoto/.test(seen[2]), seen.join(' / ')); },
  camera_front: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="lens"]') && !document.querySelector('[data-testid="yes"]').disabled`, 20_000, 'front lens'); await p.click('[data-testid="yes"]'); },
  flash: async (p, kind) => { if (kind === 'android') { await p.click('[data-testid="start"]'); await p.until(`window.__torch`); } else { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="manual"]')`); } await p.click('[data-testid="yes"]'); },
  motion: async (p, kind) => { await p.click('[data-testid="start"]'); if (kind === 'ios') await p.until(`window.__asked`); await p.until(`document.querySelector('[data-testid="tilt"]')`);
    for (const [x, y] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) { await p.js(`window.__tilt(${x}, ${y})`); await sleep(60); } },
  compass: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="turned"]')`); for (const h of [10, 60, 130]) { await p.js(`window.__heading(${h})`); await sleep(60); } },
  proximity: (p) => p.click('[data-testid="yes"]'),
  gps: (p) => p.click('[data-testid="start"]'),
  vibration: async (p, kind) => { if (kind === 'android') { await p.click('[data-testid="start"]'); ok('the vibration test drives the motor', !!(await p.js(`window.__vibrated`))); } else ok('with no vibration API the test asks the person', await p.js(`!!document.querySelector('[data-testid="manual"]')`)); await p.click('[data-testid="yes"]'); },
  wifi: async (p) => { await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="online"]')`); await p.click('[data-testid="yes"]'); },
  mobile_data: async (p, kind) => { if (kind === 'ios') { await p.click('[data-testid="no-sim"]'); return; } await p.click('[data-testid="start"]'); await p.until(`document.querySelector('[data-testid="online"]')`); await p.click('[data-testid="yes"]'); },
  bluetooth: (p) => p.click('[data-testid="yes"]'),
  nfc: async (p) => { await p.click('[data-testid="start"]'); },
  charging: async (p, kind) => { if (kind === 'android') { await p.until(`document.querySelector('[data-testid="battery"]')?.textContent.includes('62%')`); await p.js(`window.__plug()`); } else { ok('with no battery API the charging test asks the person', await p.js(`!!document.querySelector('[data-testid="manual"]')`)); await p.click('[data-testid="yes"]'); } },
  wireless_charging: (p) => p.click('[data-testid="choice-works"]'),
  battery_shot: (p) => uploadShot(p), imei_shot: (p) => uploadShot(p),
  storage: (p) => p.click('[data-testid="choice-s128"]')
};
// a real 1 x 1 PNG stands in for the screenshot; the vision adapter's fake reads it
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const uploadShot = (p) => p.js(`(() => { const i = document.querySelector('[data-testid="shot"]'); const b = Uint8Array.from(atob('${PNG}'), (c) => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([b], 'shot.png', { type: 'image/png' })); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); })()`);

async function runTest(kind, s, { failItem, skipItem }) {
  const p = await openPage(kind, 375);
  await p.go(`/test/${s.test}`);
  ok(`${kind}: the test page opens from its link and names the model, not the person`, await p.js(`document.querySelector('h1').textContent.includes(${JSON.stringify(s.title)}) && !document.body.textContent.includes('Avery')`));
  if (kind === 'android') await layout(p, 'self-test-intro');
  await p.resize(375, 760);
  await p.click('[data-testid="begin"]');
  const done = []; let shotStep = false;
  for (let guard = 0; guard < 60; guard++) {
    await p.until(`document.querySelector('[data-testid="step"]') || document.querySelector('[data-testid="summary"]')`);
    const item = await p.js(`document.querySelector('[data-testid="step"]')?.dataset.item ?? null`);
    if (!item) break;
    if (kind === 'android' && item === 'speaker' && !shotStep) { shotStep = true; await layout(p, 'self-test-step'); await p.resize(375, 760); }
    if (item === skipItem) {
      await p.click('[data-testid="skip-open"]');
      ok(`${kind}: a test cannot be skipped without a reason`, await p.js(`document.querySelector('[data-testid="skip"]').disabled`));
      await p.js(`(() => { const i = document.querySelector('[data-testid="skip-reason"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'No second phone here to call me'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await p.click('[data-testid="skip"]');
    } else if (item === failItem) { if (await p.js(`!!document.querySelector('[data-testid="start"]')`)) await p.click('[data-testid="start"]'); await p.click('[data-testid="no"]'); }
    else if (STEPS[item]) await STEPS[item](p, kind);
    else throw new Error(`no step for ${item}`);
    await p.until(`document.querySelector('[data-testid="step"]')?.dataset.item !== ${JSON.stringify(item)}`, 25_000, `${item} to finish`).catch(async (e) => { throw new Error(`${e.message}; page says: ${await p.js(`document.querySelector('[data-testid="error"]')?.textContent ?? ''`)}`); });
    done.push(item);
  }
  if (kind === 'android') { await layout(p, 'self-test-summary'); await p.resize(375, 760); }
  await p.click('[data-testid="finish"]');
  await p.until(`document.querySelector('[data-testid="self-test-done"]')`);
  const counts = await p.js(`document.querySelector('[data-testid="counts"]').textContent`);
  if (kind === 'android') await layout(p, 'self-test-done');
  await p.close();
  return { done, counts };
}

try {
  // 1. Android: everything measured
  const a = await runTest('android', android, {});
  ok('android: every test ran, NFC included', a.done.length === 27 && a.done.includes('nfc'), `${a.done.length}: ${a.done.join(',')}`);
  ok('android: every test passed with the sensors present', /^27 passed, 0 failed, 0 skipped/.test(a.counts), a.counts);
  const ar = await sql`select item_key, outcome, value, cardinality(doc_ids) docs from app.checklist_result x join app.checklist_run r on r.id = x.run_id where r.subject_id = ${android.device}`;
  const av = Object.fromEntries(ar.map((r) => [r.item_key, r]));
  ok('the answers carry what the sensors measured', av.touch_grid?.value.cells === 60 && av.multi_touch?.value.fingers === 5 && av.camera_back?.value.lenses === 3 && av.gps?.value.accuracy === 12 && av.charging?.value.detected === true && av.flash?.value.torch === true && av.nfc?.value.scan === true && av.motion?.value.gyro === true && av.compass?.value.turned >= 90,
    JSON.stringify(ar.map((r) => [r.item_key, r.value])).slice(0, 600));
  ok('where the phone is never leaves it: only how exact the fix was', !JSON.stringify(av.gps?.value).match(/43\.1|79\.1|lat|lon/));
  ok('the screenshots were read by the vision adapter and kept as files of that sale', av.imei_shot?.value.text === '356938035643809' && av.imei_shot.docs === 1 && av.battery_shot?.value.number === '87' && av.battery_shot.docs === 1
    && (await sql`select count(*)::int n from app.document where sale_id = ${android.id} and kind = 'test_shot'`)[0].n === 2);
  const run1 = (await sql`select status, grade, token from app.checklist_run where subject_id = ${android.device}`)[0];
  ok('the finished test is graded and closed', run1.status === 'done' && run1.grade.overall === 'A' && run1.grade.counts.pass === 27);
  ok('the seller is emailed the results and Intake is alerted', (await sql`select count(*)::int n from app.notification_outbox where code = 'device_self_test_received' and to_address = ${`e2e-${run}@example.test`}`)[0].n === 1
    && (await sql`select count(*)::int n from app.notification_outbox where code = 'staff_self_test_done' and vars ->> 'sale_code' = ${android.code}`)[0].n >= 1
    && (await sql`select count(*)::int n from app.alert where code = 'staff_self_test_done' and url = ${'/staff/sales/' + android.id}`)[0].n >= 1);

  // 2. iOS Safari: fallbacks, one failed, one skipped
  const i = await runTest('ios', ios, { failItem: 'speaker', skipItem: 'earpiece' });
  ok('ios: every test for an iPhone ran, with no NFC test', i.done.length === 26 && !i.done.includes('nfc'), `${i.done.length}`);
  ok('ios: one failed and two skipped (no SIM, and the skipped one)', /^23 passed, 1 failed, 2 skipped/.test(i.counts), i.counts);
  const ir = Object.fromEntries((await sql`select item_key, outcome, value, skip_reason from app.checklist_result x join app.checklist_run r on r.id = x.run_id where r.subject_id = ${ios.device}`).map((r) => [r.item_key, r]));
  ok('ios: the tests with no API were answered by the person and say so', ir.vibration?.value.manual === true && ir.charging?.value.manual === true && ir.flash?.value.manual === true && ir.motion?.outcome === 'pass' && ir.compass?.outcome === 'pass');
  ok('ios: the skip keeps its reason', ir.earpiece?.outcome === 'skipped' && ir.earpiece.skip_reason === 'No second phone here to call me' && ir.mobile_data?.skip_reason === 'No SIM card to test with');

  // 3. the sale page shows the failed and skipped tests; a sale with an open test shows the QR code
  const sp = await openPage('', 375);
  await sp.go(`/sale/${ios.token}`);
  const loud = await sp.js(`document.querySelector('[data-testid="tests-loud"]')?.textContent ?? ''`);
  ok('the sale page shows the failed and the skipped tests with the reason', loud.includes('The bottom speaker is loud and clear') && loud.includes('Failed') && loud.includes('No second phone here to call me'), loud.slice(0, 200));
  await layout(sp, 'sale-self-results');
  const again = (await sql`select app.self_test_start(${android.id}, '{}'::jsonb) ->> 'token' t`)[0].t;
  await sp.go(`/sale/${android.token}`);
  ok('a sale with an open test shows the QR code and the link for that phone', await sp.js(`!!document.querySelector('[data-testid="test-qr"] path') && document.querySelector('[data-testid="test-link"]').getAttribute('href') === '/test/${again}'`));
  await layout(sp, 'sale-test-qr');
  await sp.close();

  // 4. the staff device test and the seller's results and signing form, at every width
  if (process.env.SESSION_SECRET) {
    const staffId = (await sql`select md5(${'e2e:intake:' + run})::uuid id`)[0].id;
    await sql`select app.staff_sign_in(${sql.json({ id: staffId, email: `e2e-intake-${run}@example.test`, name: 'E2E Intake', role: 'intake', sid: `e2e-${run}` })})`;
    const now = Math.floor(Date.now() / 1000);
    const cookie = `${cookieName('buyback')}=${await seal(newSession({ sid: `e2e-${run}`, sub: staffId, role: 'intake', functions: [], aal: 'aal2', sfa: now, mv: 1 }), process.env.SESSION_SECRET)}`;
    const door = async (call, name, p) => (await sql`select app.door(${staffId}, 'aal2', ${call}, ${name}, ${sql.json(p)}) r`)[0].r;
    await sql`update app.sale set status = 'received', received_at = now() where id = ${ios.id}`;
    await door('staff_do', 'intake_test_start', { device_id: ios.device });
    const st = await openPage('', 1280, 900, cookie);
    await st.go(`/staff/sales/${ios.id}/test/${ios.device}`);
    ok('Intake opens the device test with the seller\'s own results beside it', await st.js(`!!document.querySelector('[data-testid="staff-checklist"]') && document.body.textContent.includes("The seller's own test")`));
    await st.js(`[...document.querySelectorAll('[data-item="id_reset"] button')].find((b) => b.textContent === 'Pass').click()`);
    await st.until(`document.querySelector('[data-item="id_reset"]')?.textContent.includes('Answer: passed')`, 15_000, 'the saved answer');
    ok('an answer given on the screen is saved', (await sql`select count(*)::int n from app.checklist_result x join app.checklist_run r on r.id = x.run_id where r.subject_id = ${ios.device} and r.stage = 'staff' and x.item_key = 'id_reset' and x.outcome = 'pass'`)[0].n === 1);
    await layout(st, 'staff-device-test');
    await st.go(`/staff/sales/${ios.id}`);
    ok('the sale page sends Intake to the device test', await st.js(`!!document.querySelector('a[href="/staff/sales/${ios.id}/test/${ios.device}"]')`));
    await layout(st, 'staff-sale');
    await st.close();
    // finish the staff test in the database (the suite in db/tests covers each rule), then the seller's final offer screen
    const items = (await door('staff_read', 'intake_test_get', { device_id: ios.device })).items;
    const photo = async () => (await sql`insert into app.document (kind, sale_id, device_id, storage_key, content_type, bytes, sha256, by_staff) values ('intake_photo', ${ios.id}, ${ios.device}, ${'intake/e2e-' + run + '-' + Math.random().toString(36).slice(2)}, 'image/png', 68, 'aa', ${staffId}) returning id`)[0].id;
    const imei = (() => { const b = '35' + String(Date.now()).slice(-12); let sum = 0; [...b].forEach((ch, k) => { let d = Number(ch); if (k % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; }); return b + String((10 - (sum % 10)) % 10); })();
    for (const it of items) {
      const v = { device_id: ios.device, item: it.key, retested: true };
      if (it.key === 'scr_ml') Object.assign(v, { choice: 'deep', scale_shown: true, doc_ids: [await photo()] });
      else if (it.key === 'fn_speaker') Object.assign(v, { outcome: 'fail' });
      else if (it.widget === 'choice') v.choice = it.choices.find((ch) => ch.outcome === 'pass').id;
      else if (it.key === 'id_imei') Object.assign(v, { outcome: 'pass', value: { text: imei } });
      else if (it.key === 'id_imei2' || it.key === 'bat_cycles') v.choice = 'absent';
      else if (it.key === 'id_serial') Object.assign(v, { outcome: 'pass', value: { text: 'E2E' + run.toUpperCase().slice(-6) } });
      else if (it.widget === 'text') Object.assign(v, { outcome: 'pass', value: { text: 'MLPF3VC/A' } });
      else if (it.widget === 'number') Object.assign(v, { outcome: 'pass', value: { number: '91' } });
      else v.outcome = 'pass';
      if (it.photo === 'always') v.doc_ids = [await photo()];
      await door('staff_do', 'intake_test_save', v);
    }
    await door('staff_do', 'intake_test_finish', { device_id: ios.device });
    await door('staff_do', 'intake_finish', { id: ios.id, reason: 'Deep scratches on the screen and the bottom speaker does not work, so the grade is Broken.' });
    const fo = await openPage('', 375);
    await fo.go(`/sale/${ios.token}`);
    const txt = await fo.js(`document.querySelector('[data-testid="price-change-text"]')?.textContent ?? ''`);
    ok('the final offer shows what the seller signs, naming the checks that changed the price', txt.includes('Screen, middle left: Deep scratches you can feel (1 photo on file)') && txt.includes('Bottom speaker: Failed'), txt.slice(0, 300));
    ok('our results show with the photo link for the damaged zone', await fo.js(`[...document.querySelectorAll('[data-testid="tests-loud"] a')].some((a) => /^\\/files\\/[0-9a-f-]{36}\\?t=/.test(a.getAttribute('href')))`));
    await layout(fo, 'sale-final-offer');
    await fo.resize(375, 900);
    await fo.js(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set(document.querySelector('#fa-name'), 'Avery Longname-Example'); document.querySelector('input[name="d_seen"]').click(); })()`);
    await fo.js(`[...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Sign and accept')).click()`);
    await fo.until(`document.querySelector('[data-testid="price-change-signed"]')`, 20_000, 'the signed line');
    ok('the seller signs for the price changes on the page; the signature and both notices are recorded', (await sql`select count(*)::int n from app.deduction_acceptance where sale_id = ${ios.id} and signer_name = 'Avery Longname-Example'`)[0].n === 1
      && (await sql`select status from app.sale where id = ${ios.id}`)[0].status === 'final_offer_accepted'
      && (await sql`select count(*)::int n from app.notification_outbox where code = 'final_offer_signed' and to_address = ${`e2e-${run}@example.test`}`)[0].n === 1
      && (await sql`select count(*)::int n from app.alert where code = 'staff_final_offer_signed' and url = ${'/staff/sales/' + ios.id}`)[0].n >= 1);
    await layout(fo, 'sale-signed');
    await fo.close();
  }
  ok('no script error on any page', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
} catch (e) { failed++; console.log(`FAIL the run stopped: ${e.message}`); }
finally { try { ws.close(); } catch { /* closed */ } chrome.kill('SIGKILL'); await sleep(200); try { rmSync(profile, { recursive: true, force: true }); } catch { /* next run */ } await sql.end(); }
console.log(`\ne2e: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
