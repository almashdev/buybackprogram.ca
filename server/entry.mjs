// The site's entry on the Almash server (docs/hosting/README.md). It starts the standalone Next.js server on an inner
// port and stands in front of it for the programmatic pages (/sell, /worth, /business), as SEO_PAGES.md section 2 asks:
//   - the origin page store: rendered HTML gzipped on disk, key = path + build, fresh 10 minutes, then served at once
//     while one background render refreshes it (up to a day), kept 30 days, least recently used out past 2 GB;
//   - stale on error: when the app answers 5xx, cannot be reached or takes more than 4 s, the kept copy (up to 7 days)
//     is served with `x-edge-stale: 1`;
//   - the render cap: 2 programmatic renders at once; people wait their turn, a crawler finding it full gets 503
//     with Retry-After 120;
//   - crawler pace: crawlers together get 60 programmatic renders a minute, then 503 with Retry-After 60;
//   - search engines (REQ-667): a verified Google or Bing crawler never gets the Busy 503: it gets the kept copy (up to
//     7 days old) or a turn in its own lane (CRAWLER_RENDERS, 2 by default), outside the pace.
// Everything else passes straight through. Every answer from the store gets a fresh CSP nonce.
//   PORT=3000 node entry.mjs     (beside server.js in the image; locally: node server/entry.mjs)
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PROGRAMMATIC_CC, Pace, PageStore, RenderGate, SingleFlight, cacheable, crawlerVerifier, foreignHost, isCrawler, keyOf, newNonce, plan, proxyPeers, storable, swapNonce, visitorIp } from './page-store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const num = (k, d) => (Number.isFinite(Number(process.env[k])) && process.env[k] !== '' && process.env[k] !== undefined ? Number(process.env[k]) : d);
const PORT = num('PORT', 3000);
const INNER = num('INNER_PORT', PORT + 1000);
const SERVER = process.env.NEXT_SERVER_JS || (fs.existsSync(path.join(HERE, 'server.js')) ? path.join(HERE, 'server.js') : path.join(HERE, '..', '.next', 'standalone', 'server.js'));
const BUILD_ID = (() => { try { return fs.readFileSync(path.join(path.dirname(SERVER), '.next', 'BUILD_ID'), 'utf8').trim(); } catch { return 'dev'; } })();
const EPOCH = `${process.env.APP_VERSION || ''}:${BUILD_ID}`;
const OURS = [new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://buybackprogram.ca').hostname, 'buybackprogram.ca'];
const ON = process.env.PAGE_CACHE !== '0';
const FRESH_MS = num('PAGE_CACHE_FRESH_S', 600) * 1000, SWR_MS = num('PAGE_CACHE_SWR_S', 86400) * 1000, STALE_MS = 7 * 86400e3, WAIT_MS = 4000;
const store = ON ? new PageStore({ dir: process.env.PAGE_CACHE_DIR || '/data/page-cache', maxBytes: num('PAGE_CACHE_MAX_MB', 2048) * 1024 ** 2 }) : null;
const gate = new RenderGate(num('RENDER_CAP', 2)), pace = new Pace(num('CRAWLER_PAGES_PER_MIN', 60)), flight = new SingleFlight();
// REQ-667 (the reference brand 992a8d46): verified search engines render in their own lane and wait their turn
const searchGate = new RenderGate(num('CRAWLER_RENDERS', 2));
const isSearchCrawler = crawlerVerifier({ reverse: (ip) => dns.reverse(ip), resolve: (h, family) => (family === 6 ? dns.resolve6(h) : dns.resolve4(h)) });
// CF-Connecting-IP is believed only from Caddy (container `caddy` on the business network) or this container
const isProxy = proxyPeers(async (h) => (await dns.lookup(h, { all: true })).map((a) => a.address), (process.env.TRUSTED_PROXY_HOSTS || 'caddy').split(',').map((h) => h.trim()).filter(Boolean));
const log = (m) => console.log(`[entry] ${m}`);
// Usage guard: while the app's usage job has left the flag file (server load past its limit), a kept copy up to 7 days
// old is served as it is, with no new render. Checked at most every 30 seconds.
const DEGRADE = path.join(process.env.PAGE_CACHE_DIR || '/data/page-cache', '.degrade');
let degraded = { at: 0, on: false };
const isDegraded = () => { const now = Date.now(); if (now - degraded.at > 30_000) degraded = { at: now, on: fs.existsSync(DEGRADE) }; return degraded.on; };

// ------------------------------------------------------------------ the app on the inner port
const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(INNER), HOSTNAME: '127.0.0.1' }, stdio: 'inherit' });
child.on('exit', (code) => { log(`app stopped (${code})`); process.exit(code ?? 1); });
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { child.kill(sig); });

const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer']);
/** The visitor's host and scheme for the app (Caddy sets them in production; kept as they arrive, else filled in). */
function innerHeaders(req) {
  const h = { ...req.headers };
  if (!h['x-forwarded-host'] && h.host) h['x-forwarded-host'] = h.host;
  if (!h['x-forwarded-proto']) h['x-forwarded-proto'] = 'http';
  return h;
}
function forward(req, res) {
  const up = http.request({ host: '127.0.0.1', port: INNER, method: req.method, path: req.url, headers: innerHeaders(req) }, (r) => {
    const h = {}; for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k)) h[k] = v;
    res.writeHead(r.statusCode ?? 502, h); r.pipe(res);
  });
  up.on('error', () => { if (!res.headersSent) { res.writeHead(502, { 'content-type': 'text/plain' }); } res.end('The site is starting. Please try again in a moment.'); });
  req.pipe(up);
}
/** Render one page on the inner app and read it whole (programmatic pages are small). */
function render(req) {
  return new Promise((ok) => {
    const headers = innerHeaders(req); delete headers['accept-encoding'];
    const up = http.request({ host: '127.0.0.1', port: INNER, method: 'GET', path: req.url, headers }, (r) => {
      const chunks = []; r.on('data', (c) => chunks.push(c));
      r.on('end', () => ok({ status: r.statusCode ?? 502, headers: r.headers, html: Buffer.concat(chunks).toString('utf8') }));
      r.on('error', () => ok(null));
    });
    up.setTimeout(30_000, () => up.destroy());
    up.on('error', () => ok(null)); up.end();
  });
}
const KEEP_HEADERS = ['content-type', 'content-security-policy', 'x-robots-tag', 'link', 'x-almash-schema', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-frame-options', 'cross-origin-opener-policy'];
function send(req, res, page, state) {
  const nonce = newNonce();
  const { html, csp } = swapNonce(page.html, page.headers['content-security-policy'], nonce);
  const h = {};
  for (const k of KEEP_HEADERS) if (page.headers[k] !== undefined) h[k] = page.headers[k];
  if (csp) h['content-security-policy'] = csp;
  h['cache-control'] = page.status === 200 ? PROGRAMMATIC_CC : 'no-store';
  h['x-page-cache'] = state;
  if (state === 'stale') h['x-edge-stale'] = '1';
  res.writeHead(page.status, h);
  res.end(req.method === 'HEAD' ? undefined : html);
}
/** One render through the cap, stored when it is a plain public 200. Resolves null when the app did not answer.
 *  One run per page and lane: a verified crawler or a person never joins a crawler's run that the cap refused. */
function renderAndKeep(req, key, crawler, lane = gate) {
  return flight.run(`${lane === searchGate ? 'search' : crawler ? 'crawler' : 'people'}:${key}`, async () => {
    if (crawler && !lane.tryEnter()) return { refused: 120 };
    if (!crawler) await lane.enter();
    try {
      const r = await render(req);
      // a page that is gone (a retired model, REQ-667) drops its kept copy, so the copy never hides the 410
      if (r?.status === 410) store.drop(key);
      if (r && storable(r.status, r.headers)) { try { store.put(key, { status: r.status, headers: Object.fromEntries(KEEP_HEADERS.filter((k) => r.headers[k] !== undefined).map((k) => [k, r.headers[k]])), html: r.html }); } catch (e) { log(`store: ${e.message}`); } }
      return r;
    } finally { lane.leave(); }
  });
}
const busy = (res, s) => { res.writeHead(503, { 'retry-after': String(s), 'content-type': 'text/plain', 'cache-control': 'no-store' }); res.end('Busy. Please come back shortly.'); };

async function programmatic(req, res) {
  const key = keyOf(req.url, EPOCH), crawler = isCrawler(req.headers['user-agent']);
  const search = crawler && await isSearchCrawler(await visitorIp(req, isProxy), req.headers['user-agent']);
  const copy = store.get(key);
  const step = plan({ copy, freshMs: isDegraded() ? STALE_MS : FRESH_MS, swrMs: SWR_MS });
  if (step === 'hit') return send(req, res, copy, 'hit');
  if (search) {
    // a verified search engine: the kept copy up to 7 days old (refreshed in its lane), else a render in its lane
    if (copy && copy.ageMs <= STALE_MS) { send(req, res, copy, 'crawler'); if (!isDegraded()) void renderAndKeep(req, key, false, searchGate); return; }
    const r = await renderAndKeep(req, key, false, searchGate);
    if (!r || r.refused) return busy(res, 30);
    if (storable(r.status, r.headers)) return send(req, res, r, 'miss');
    const h = {}; for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k) && k !== 'content-length' && k !== 'x-page-public') h[k] = v;
    res.writeHead(r.status, h); return res.end(req.method === 'HEAD' ? undefined : r.html);
  }
  if (step === 'stale-refresh') { send(req, res, copy, 'revalidate'); if (!crawler || pace.take()) void renderAndKeep(req, key, false); return; }
  if (crawler && !pace.take()) return copy && copy.ageMs <= STALE_MS ? send(req, res, copy, 'stale') : busy(res, 60);
  const timer = new Promise((ok) => setTimeout(() => ok('slow'), WAIT_MS));
  const r = await Promise.race([renderAndKeep(req, key, crawler), timer]);
  if (r && r !== 'slow' && r.refused) return copy && copy.ageMs <= STALE_MS ? send(req, res, copy, 'stale') : busy(res, r.refused);
  const failed = r === 'slow' || !r || r.status >= 500;
  if (failed && copy && copy.ageMs <= STALE_MS) return send(req, res, copy, 'stale');
  const done = r === 'slow' ? await renderAndKeep(req, key, crawler) : r;
  if (!done || done.refused) return busy(res, done?.refused ?? 30);
  if (storable(done.status, done.headers)) return send(req, res, done, 'miss');
  // a 404, a redirect or a page that sets a cookie: passed on as the app gave it, never kept
  const h = {}; for (const [k, v] of Object.entries(done.headers)) if (!HOP.has(k) && k !== 'content-length' && k !== 'x-page-public') h[k] = v;
  res.writeHead(done.status, h); res.end(req.method === 'HEAD' ? undefined : done.html);
}

http.createServer((req, res) => {
  if (store && !foreignHost(req.headers['x-forwarded-host'] ?? req.headers.host, OURS) && cacheable(req.method, req.url ?? '/', req.headers.cookie)) {
    programmatic(req, res).catch((e) => { log(`page: ${e.message}`); if (!res.headersSent) busy(res, 30); else res.end(); });
    return;
  }
  forward(req, res);
}).listen(PORT, process.env.HOSTNAME || '0.0.0.0', () => log(`listening on ${PORT}, app on ${INNER}, page store ${ON ? 'on' : 'off'}`));
