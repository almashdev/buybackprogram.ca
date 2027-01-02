// Draws the store pictures' captures from a browser build of the app against a local site with sample data.
//   node scripts/look/shots.mjs <build folder> <plan.json> <captures>
// plan.json: { "seller": "<a seller session token>", "offered": "<sale id with an offer to sign>", "accepted": "<sale id just accepted>" }
// A local site must run on port 3400 (never the live one). Then: node node_modules/@almash/kit/bin/native-store-frame.mjs <captures> (repo root).
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const [BUILD, PLAN, OUT] = process.argv.slice(2), who = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? import.meta.dirname}/x.js`)('playwright');
http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) { const headers = { ...q.headers, host: 'localhost:3400' }; delete headers.origin; const x = http.request({ host: '127.0.0.1', port: 3400, path: q.url, method: q.method, headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); x.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(x); return; }
  const js = q.url === '/app.js'; r.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }); fs.createReadStream(`${BUILD}/${js ? 'app.js' : 'index.html'}`).pipe(r);
}).listen(3406);

/** Points, what the system keeps free (top, right, bottom, left), pixels per point, and which phone it says it is. */
const DEVICES = {
  'iphone-6.9': [440, 956, [62, 0, 34, 0], 3, 'ios'], 'ipad-13': [1032, 1376, [24, 0, 20, 0], 2, 'ios'],
  'iphone-duo-outer': [466, 678, [0, 84, 34, 0], 3, 'ios'], 'iphone-duo-inner': [951, 669, [0, 84, 34, 0], 3, 'ios'],
  'android-phone': [412, 780, [32, 0, 16, 0], 3, 'android'], 'android-tablet': [800, 1280, [32, 0, 16, 0], 2, 'android']
};
const press = async (p, words) => { await p.getByText(words, { exact: true }).locator('visible=true').last().click(); await p.waitForTimeout(600); };
/** Brings the words to `gap` points under the top of the window, in whichever part of the page scrolls. */
const bring = (p, words, gap) => p.getByText(words, { exact: true }).locator('visible=true').last().evaluate((e, g) => { for (let q = e.parentElement; q; q = q.parentElement) if (/(auto|scroll)/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight + 4) { q.scrollTop += e.getBoundingClientRect().top - g; return; } }, gap);
const pick = async (p) => { await press(p, 'iPhone'); await press(p, 'Choose the model').catch(() => {}); await press(p, 'iPhone 13'); await press(p, '128GB'); await press(p, 'Unlocked'); await press(p, 'Good'); };
const sale = async (p, id) => { await press(p, 'Account'); await p.waitForTimeout(1500); await p.evaluate((x) => window.__go(x), `/account/sales/${id}`); await p.waitForTimeout(3000); };
const type = async (p, label, text) => { await p.getByLabel(label, { exact: true }).locator('visible=true').last().fill(text); };
/** In the order and with the captions of store/screenshots.json. */
const SHOTS = [
  { signed: false, async go() {} },
  { signed: false, async go(p) { await press(p, 'Get a quote').catch(() => {}); await pick(p); await bring(p, 'Model', 110); } },
  { signed: true, async go(p) { await sale(p, who.offered); } },
  { signed: true, async go(p) { await sale(p, who.offered); await type(p, 'Full legal name (this is your signature)', 'Avery Example'); await type(p, 'Street address', '100 Example Street'); await type(p, 'City', 'Toronto'); await type(p, 'Postal code', 'M5V 2T6'); await p.evaluate(() => document.activeElement?.blur()); await bring(p, 'Accept and sign', 130); } },
  { signed: true, async go(p) { await sale(p, who.accepted); await bring(p, 'Get the test code', p.viewportSize().height * 0.6); } }
];
const browser = await chromium.launch(); let bad = 0;
for (const [device, [w, h, [top, right, bottom, left], dpr, os]] of Object.entries(DEVICES)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(device)) continue;
  fs.mkdirSync(`${OUT}/${device}`, { recursive: true });
  for (const [n, shot] of SHOTS.entries()) {
    if (process.env.SHOT && !process.env.SHOT.split(',').includes(String(n + 1))) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'America/Toronto', locale: 'en-CA' });
    await ctx.addInitScript(([insets, os1, token]) => { window.__insets = insets; localStorage.setItem('look:os', os1); if (token) localStorage.setItem('ss:buyback.seller', token); }, [{ top, right, bottom, left }, os, shot.signed ? who.seller : null]);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    const name = `${OUT}/${device}/0${n + 1}.png`;
    try { await p.goto('http://127.0.0.1:3406/'); await p.waitForTimeout(2500); await shot.go(p); await p.waitForTimeout(3000); } catch (e) { errors.push(e.message.slice(0, 300)); }
    await p.screenshot({ path: name }); await ctx.close();
    if (errors.length) { bad++; console.log(device, n + 1, [...new Set(errors)].slice(0, 3)); }
  }
  console.log('drawn', device);
}
await browser.close(); console.log(`${bad} pictures with errors`); process.exit(0);
