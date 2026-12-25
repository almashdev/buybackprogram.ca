// The origin page store, render cap and crawler pace of docs/handoff/SEO_PAGES.md section 2, for the Node entry
// (server/entry.mjs). Plain JavaScript with no imports from the app, so the entry runs from the image as it is and the
// unit tests (server/page-store.test.mjs) run without a build.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/** The programmatic families: generated on demand from one database read, so they are the pages worth keeping. */
export const PROGRAMMATIC = /^\/(sell|worth|business|sell-[a-z]+(?:-[a-z]+)?)\/[a-z0-9][a-z0-9/-]{0,200}$/;
/** Same as the kit's bot shield CRAWLER (node_modules/@almash/kit/src/security/bot-shield.ts); a unit test keeps them equal. */
export const CRAWLER = /bot\b|bot\/|crawler|spider|slurp/i;
/** A visitor with one of these cookies may see something personal: never cached, never served from the store. */
export const SESSION_COOKIE = /(?:^|;\s*)(?:__Host-)?(?:bb_seller|buyback_staff|bb_break_glass)=/;
/** What the origin tells Cloudflare and browsers (1 day at the edge, 7 days stale while it refreshes). */
export const PROGRAMMATIC_CC = 'public, max-age=600, s-maxage=86400, stale-while-revalidate=604800';

/** Whether a request may be answered from (and stored in) the page store. */
/** A public name that is not this site's: a Sales person's own domain. The same rule as foreignHost in src/features/staff-pages/model.ts
 *  (a test compares them). Such a visit never reads or fills the page store and never shares a render. */
export function foreignHost(raw, ours) {
  const h = String(raw ?? '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) || /\.(internal|local|localhost|lan|home|corp)$/.test(h)) return null;
  return ours.some((d) => d && (h === d || h.endsWith(`.${d}`))) ? null : h;
}
export function cacheable(method, rawUrl, cookie) {
  if (method !== 'GET' && method !== 'HEAD') return false;
  const q = rawUrl.indexOf('?');
  if (q !== -1) return false;
  return PROGRAMMATIC.test(rawUrl) && !SESSION_COOKIE.test(cookie ?? '');
}
export const isCrawler = (ua) => !!ua && CRAWLER.test(ua);
/** Key = path + template epoch (the build), so a deploy starts a fresh set without deleting anything by hand. */
export const keyOf = (pathname, epoch) => createHash('sha256').update(`${epoch}\n${pathname}`).digest('hex');

/** A stored page's response may be stored only when it is a plain public HTML 200. */
// Next.js answers every dynamic page with `private, no-store`, so the app marks a public programmatic page with
// `x-page-public: 1` (src/proxy.ts, only for a plain GET with no query and no session cookie). That mark is the
// app's own word that the page is the same for everyone; without it the cache-control rule decides.
export const PUBLIC_MARK = 'x-page-public';
export function storable(status, headers) {
  const type = String(headers['content-type'] ?? '');
  const open = headers[PUBLIC_MARK] === '1' || !/no-store|private/.test(String(headers['cache-control'] ?? ''));
  return status === 200 && !headers['set-cookie'] && type.startsWith('text/html') && open;
}

const NONCE_ATTR = /nonce="([A-Za-z0-9+/=_-]{8,})"/;
export const newNonce = () => randomBytes(16).toString('base64');
/** A kept page carries the nonce of the render that made it; every answer gets a fresh one in the page and the policy. */
export function swapNonce(html, csp, nonce) {
  const m = NONCE_ATTR.exec(html);
  if (!m) return { html, csp };
  const old = m[1];
  return { html: html.split(`nonce="${old}"`).join(`nonce="${nonce}"`), csp: (csp ?? '').split(`'nonce-${old}'`).join(`'nonce-${nonce}'`) };
}

/**
 * Rendered pages gzipped on disk, least recently used first out once the byte cap is passed. Each entry is
 * `<key>.gz` plus `<key>.json` (status headers and when it was stored). The index lives in memory and is rebuilt from
 * the directory at start.
 */
export class PageStore {
  constructor({ dir, maxBytes = 2 * 1024 ** 3, keepMs = 30 * 86400e3, now = () => Date.now() }) {
    this.dir = dir; this.maxBytes = maxBytes; this.keepMs = keepMs; this.now = now;
    this.index = new Map(); // key -> { bytes, used }
    this.bytes = 0;
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.gz')) continue;
      const key = f.slice(0, -3);
      try { const st = fs.statSync(path.join(dir, f)); this.index.set(key, { bytes: st.size, used: st.mtimeMs }); this.bytes += st.size; } catch { /* gone */ }
    }
  }
  get(key) {
    const e = this.index.get(key);
    if (!e) return null;
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(this.dir, `${key}.json`), 'utf8'));
      if (this.now() - meta.at > this.keepMs) { this.drop(key); return null; }
      const html = zlib.gunzipSync(fs.readFileSync(path.join(this.dir, `${key}.gz`))).toString('utf8');
      e.used = this.now();
      return { ...meta, html, ageMs: this.now() - meta.at };
    } catch { this.drop(key); return null; }
  }
  put(key, { status, headers, html }) {
    const gz = zlib.gzipSync(Buffer.from(html, 'utf8'), { level: 6 });
    if (gz.length > this.maxBytes / 4) return;
    const tmp = path.join(this.dir, `.${key}.${process.pid}`);
    fs.writeFileSync(`${tmp}.json`, JSON.stringify({ status, headers, at: this.now() }));
    fs.writeFileSync(`${tmp}.gz`, gz);
    fs.renameSync(`${tmp}.json`, path.join(this.dir, `${key}.json`));
    fs.renameSync(`${tmp}.gz`, path.join(this.dir, `${key}.gz`));
    const old = this.index.get(key);
    if (old) this.bytes -= old.bytes;
    this.index.set(key, { bytes: gz.length, used: this.now() });
    this.bytes += gz.length;
    this.evict();
  }
  drop(key) {
    const e = this.index.get(key);
    if (e) { this.bytes -= e.bytes; this.index.delete(key); }
    for (const ext of ['.gz', '.json']) fs.rm(path.join(this.dir, key + ext), { force: true }, () => {});
  }
  evict() {
    if (this.bytes <= this.maxBytes) return;
    const order = [...this.index.entries()].sort((a, b) => a[1].used - b[1].used);
    for (const [key] of order) { if (this.bytes <= this.maxBytes * 0.9) break; this.drop(key); }
  }
}

/** At most `size` renders at once. People queue for a slot; a crawler that finds every slot taken is told to come back. */
export class RenderGate {
  constructor(size = 2) { this.size = size; this.busy = 0; this.waiting = []; }
  tryEnter() { if (this.busy < this.size) { this.busy++; return true; } return false; }
  enter() { return this.tryEnter() ? Promise.resolve() : new Promise((ok) => this.waiting.push(ok)); }
  leave() { const next = this.waiting.shift(); if (next) next(); else this.busy--; }
}

/** A sliding one-minute window: crawlers together get `perMinute` renders of programmatic pages. */
export class Pace {
  constructor(perMinute = 60, now = () => Date.now()) { this.perMinute = perMinute; this.now = now; this.hits = []; }
  take() {
    const t = this.now();
    while (this.hits.length && t - this.hits[0] >= 60_000) this.hits.shift();
    if (this.hits.length >= this.perMinute) return false;
    this.hits.push(t);
    return true;
  }
}

/** One render per path at a time: later requests for the same miss wait on the first. */
export class SingleFlight {
  constructor() { this.running = new Map(); }
  run(key, fn) {
    const had = this.running.get(key);
    if (had) return had;
    const p = Promise.resolve().then(fn).finally(() => this.running.delete(key));
    this.running.set(key, p);
    return p;
  }
}

/** What to do with a request on a programmatic path, given the kept copy (if any) and its age. */
export function plan({ copy, freshMs, swrMs }) {
  if (!copy) return 'render';
  if (copy.ageMs <= freshMs) return 'hit';
  if (copy.ageMs <= swrMs) return 'stale-refresh';
  return 'render';
}

// ------------------------------------------------------------------ search engine crawlers (REQ-667, the reference brand 992a8d46)
// A crawler that names itself Googlebot or Bingbot is checked the way Google and Bing publish: the address's reverse DNS
// name is theirs and that name resolves back to the same address. A verified crawler never meets the Busy 503
// (server/entry.mjs). The address is visitorIp below.
export const SEARCH_CRAWLER_UA = /Googlebot|Google-InspectionTool|bingbot/i;
const SEARCH_CRAWLER_HOST = /\.(googlebot\.com|google\.com|search\.msn\.com)$/i;

/** A check of (address, user agent): true only for a verified Google or Bing crawler. Answers are kept a day per address
 *  (at most `max` addresses); a DNS failure or timeout answers false and is kept a minute; requests at once share one lookup.
 *  dns: { reverse(ip): Promise<string[]>, resolve(host, family 4 or 6): Promise<string[]> } (DNS itself, never the hosts file) */
export function crawlerVerifier(dns, o = {}) {
  const max = o.max ?? 10_000, ttl = o.ttlMs ?? 86_400_000, timeoutMs = o.timeoutMs ?? 1_500;
  const seen = new Map(), pending = new Map();
  const check = async (ip) => {
    for (const name of await dns.reverse(ip)) {
      if (!SEARCH_CRAWLER_HOST.test(name)) continue;
      if ((await dns.resolve(name, ip.includes(':') ? 6 : 4)).some((a) => a.toLowerCase() === ip.toLowerCase())) return true;
    }
    return false;
  };
  return async (ip, ua, now = Date.now()) => {
    if (!ip || !ua || !SEARCH_CRAWLER_UA.test(ua)) return false;
    const hit = seen.get(ip);
    if (hit && now - hit.at < ttl) return hit.ok;
    const inFlight = pending.get(ip);
    if (inFlight) return inFlight;
    const run = (async () => {
      let timer;
      const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
      const ok = await Promise.race([check(ip).catch((e) => (e?.code === 'ENOTFOUND' || e?.code === 'ENODATA' ? false : null)), timeout]);
      clearTimeout(timer);
      if (seen.size >= max) seen.delete(seen.keys().next().value);
      // a DNS failure or timeout is kept a minute only, so a flood from one address cannot start a lookup per request
      seen.set(ip, ok === null ? { ok: false, at: now - ttl + 60_000 } : { ok, at: now });
      return ok === true;
    })().finally(() => pending.delete(ip));
    pending.set(ip, run);
    return run;
  };
}

// ------------------------------------------------------------------ the visitor's address
// Caddy writes CF-Connecting-IP on every request it passes on (the visitor's address, believed from Cloudflare's ranges
// only). The port is not published, but other containers on the business network (the hub, the database services)
// can reach it, so the header counts only when the direct peer is Caddy or this container; else the socket address.
export const plainIp = (a) => String(a ?? '').replace(/^::ffff:/i, '');
/** isProxy(peer): true for loopback or an address of one of `hosts` (Caddy's name on the network), looked up once a
 *  minute. resolve(host): Promise<string[]>. */
export function proxyPeers(resolve, hosts, ttlMs = 60_000, now = () => Date.now()) {
  let at = -Infinity, known = new Set(), pending = null;
  const refresh = () => (pending ??= Promise.all(hosts.map((h) => resolve(h).catch(() => [])))
    .then((all) => { known = new Set(all.flat().map(plainIp)); at = now(); })
    .finally(() => { pending = null; }));
  return async (peer) => {
    const p = plainIp(peer);
    if (p === '127.0.0.1' || p === '::1') return true;
    if (now() - at > ttlMs) await refresh();
    return known.has(p);
  };
}
/** The address the crawler check uses: CF-Connecting-IP from a trusted proxy, else the socket's own address. */
export async function visitorIp(req, isProxy) {
  const peer = req.socket?.remoteAddress, cf = req.headers['cf-connecting-ip'];
  return cf && (await isProxy(peer)) ? String(cf) : plainIp(peer);
}
