import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { CRAWLER as KIT_CRAWLER } from '@almash/kit/src/security/bot-shield.ts';
import { CRAWLER, PROGRAMMATIC, SESSION_COOKIE, Pace, PageStore, RenderGate, SingleFlight, cacheable, crawlerVerifier, foreignHost, isCrawler, keyOf, plan, proxyPeers, storable, swapNonce, visitorIp } from './page-store.mjs';

test('only plain programmatic GETs without a session are kept', () => {
  assert.equal(cacheable('GET', '/worth/iphone-13', ''), true);
  assert.equal(cacheable('HEAD', '/sell/iphone-13/toronto', 'bb_consent=1'), true);
  assert.equal(cacheable('GET', '/worth/iphone-13?sort=1', ''), false, 'a query string');
  assert.equal(cacheable('POST', '/worth/iphone-13', ''), false);
  assert.equal(cacheable('GET', '/staff', ''), false);
  assert.equal(cacheable('GET', '/', ''), false);
  assert.equal(cacheable('GET', '/worth/iphone-13', 'a=1; __Host-buyback_staff=x'), false, 'staff signed in');
  assert.equal(cacheable('GET', '/worth/iphone-13', 'bb_seller=x'), false, 'seller signed in');
});
test('the crawler test is the kit bot shield one', () => {
  assert.equal(CRAWLER.source, KIT_CRAWLER.source);
  // the proxy marks public pages with the same two rules the entry uses
  const proxy = fs.readFileSync(new URL('../src/proxy.ts', import.meta.url), 'utf8');
  assert.ok(proxy.includes(`const PROGRAMMATIC = /${PROGRAMMATIC.source}/;`) && proxy.includes(`const SESSION_COOKIE = /${SESSION_COOKIE.source}/;`));
  assert.equal(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
  assert.equal(isCrawler('Mozilla/5.0 (iPhone) Safari/605'), false);
});
test('keys change with the build', () => assert.notEqual(keyOf('/worth/a', 'v1'), keyOf('/worth/a', 'v2')));
test('only a public HTML 200 is stored', () => {
  assert.equal(storable(200, { 'content-type': 'text/html; charset=utf-8' }), true);
  assert.equal(storable(404, { 'content-type': 'text/html' }), false);
  assert.equal(storable(200, { 'content-type': 'text/html', 'set-cookie': ['a=1'] }), false);
  assert.equal(storable(200, { 'content-type': 'text/html', 'cache-control': 'private, no-store' }), false);
  assert.equal(storable(200, { 'content-type': 'application/json' }), false);
  assert.equal(storable(200, { 'content-type': 'text/html', 'cache-control': 'private, no-cache, no-store', 'x-page-public': '1' }), true);
  assert.equal(storable(200, { 'content-type': 'text/html', 'cache-control': 'private, no-store', 'x-page-public': '1', 'set-cookie': ['a=1'] }), false);
});
test('a kept page gets a fresh nonce in every script and in the policy', () => {
  const { html, csp } = swapNonce('<script nonce="AAAAAAAAAAAA">1</script><script nonce="AAAAAAAAAAAA" src="/x.js"></script>', "script-src 'self' 'nonce-AAAAAAAAAAAA'", 'BBBBBBBBBBBB');
  assert.equal(html, '<script nonce="BBBBBBBBBBBB">1</script><script nonce="BBBBBBBBBBBB" src="/x.js"></script>');
  assert.equal(csp, "script-src 'self' 'nonce-BBBBBBBBBBBB'");
});
test('the store keeps pages gzipped, reads them back and drops the least recently used past the cap', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pages-'));
  let t = 1_000;
  const big = (n) => Array.from({ length: 400 }, (_, i) => `${n}-${i}-${(i * 2654435761) % 9973}`).join(' ');
  const one = zlib.gzipSync(Buffer.from(big('a')), { level: 6 }).length, cap = Math.floor(one * 4.5);
  const s = new PageStore({ dir, maxBytes: cap, now: () => t });
  const put = (k) => { t += 10; s.put(k, { status: 200, headers: { 'content-type': 'text/html' }, html: big(k) }); };
  put('a'); put('b'); put('c'); put('d');
  t += 10; assert.equal(s.get('a').html, big('a'), 'a read refreshes a');
  put('e');
  assert.ok(s.bytes <= cap);
  assert.equal(s.get('b'), null, 'b was used least recently');
  assert.ok(s.get('a') && s.get('e'));
  const again = new PageStore({ dir, maxBytes: cap, now: () => t });
  assert.equal(again.get('e').html, big('e'), 'the index is rebuilt from disk');
  t += 31 * 86400e3; assert.equal(again.get('e'), null, 'older than 30 days is gone');
  fs.rmSync(dir, { recursive: true, force: true });
});
test('the render cap queues people and refuses crawlers when full', async () => {
  const g = new RenderGate(2);
  assert.ok(g.tryEnter() && g.tryEnter());
  assert.equal(g.tryEnter(), false, 'a crawler is refused');
  let got = false; const p = g.enter().then(() => { got = true; });
  await Promise.resolve(); assert.equal(got, false, 'a person waits');
  g.leave(); await p; assert.equal(got, true);
  g.leave(); g.leave(); assert.equal(g.busy, 0);
});
test('crawlers get 60 renders a minute', () => {
  let t = 0; const p = new Pace(60, () => t);
  for (let i = 0; i < 60; i++) assert.ok(p.take());
  assert.equal(p.take(), false);
  t = 60_000; assert.ok(p.take());
});
test('one render per path at a time', async () => {
  const f = new SingleFlight(); let n = 0;
  const r = await Promise.all([f.run('k', async () => ++n), f.run('k', async () => ++n)]);
  assert.deepEqual(r, [1, 1]);
});
test('fresh copies answer, older ones answer while refreshing, very old ones render', () => {
  assert.equal(plan({ copy: null, freshMs: 600e3, swrMs: 86400e3 }), 'render');
  assert.equal(plan({ copy: { ageMs: 1 }, freshMs: 600e3, swrMs: 86400e3 }), 'hit');
  assert.equal(plan({ copy: { ageMs: 700e3 }, freshMs: 600e3, swrMs: 86400e3 }), 'stale-refresh');
  assert.equal(plan({ copy: { ageMs: 90000e3 }, freshMs: 600e3, swrMs: 86400e3 }), 'render');
});

test('REQ-667: only a Google or Bing crawler whose reverse name resolves back to its address is verified, kept a day', async () => {
  let calls = 0;
  const names = { '66.249.66.1': ['crawl-66-249-66-1.googlebot.com'], '157.55.39.1': ['msnbot-157-55-39-1.search.msn.com'], '1.2.3.4': ['crawl.googlebot.com.evil.example'], '5.6.7.8': ['crawl-5.googlebot.com'] };
  const back = { 'crawl-66-249-66-1.googlebot.com': ['66.249.66.1'], 'msnbot-157-55-39-1.search.msn.com': ['157.55.39.1'], 'crawl-5.googlebot.com': ['66.249.66.9'] };
  const v = crawlerVerifier({
    reverse: async (ip) => { calls++; if (ip === '9.9.9.9') throw Object.assign(new Error('x'), { code: 'ETIMEOUT' }); return names[ip] ?? []; },
    resolve: async (h, family) => { assert.equal(family, 4); return back[h] ?? []; },
  });
  const gb = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
  assert.equal(await v('66.249.66.1', gb, 0), true, 'Googlebot from Google');
  assert.equal(await v('157.55.39.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 0), true, 'Bingbot from Bing');
  assert.equal(await v('1.2.3.4', gb, 0), false, 'a look-alike name');
  assert.equal(await v('5.6.7.8', gb, 0), false, 'a name that resolves to another address');
  assert.equal(await v('66.249.66.1', 'Mozilla/5.0 Chrome/120', 0), false, 'a browser is never checked');
  assert.equal(await v(null, gb, 0), false, 'no address');
  const before = calls;
  assert.equal(await v('66.249.66.1', gb, 1000), true);
  assert.equal(calls, before, 'kept: no second lookup within the day');
  assert.equal(await v('9.9.9.9', gb, 0), false, 'a DNS failure is not verified');
  await v('9.9.9.9', gb, 30_000);
  assert.equal(calls, before + 1, 'a DNS failure is kept a minute');
  await v('9.9.9.9', gb, 61_000);
  assert.equal(calls, before + 2, 'then looked up again');
  const [x, y] = await Promise.all([v('157.55.39.2', 'bingbot', 0), v('157.55.39.2', 'bingbot', 0)]);
  assert.equal(x, y);
  assert.equal(calls, before + 3, 'two requests at once share one lookup');
});

test('REQ-667: CF-Connecting-IP counts only from Caddy or this container, else the socket address', async () => {
  let t = 0, looks = 0;
  const isProxy = proxyPeers(async (h) => { looks++; return h === 'caddy' ? ['172.20.0.2'] : []; }, ['caddy'], 60_000, () => t);
  const req = (peer, cf) => ({ socket: { remoteAddress: peer }, headers: cf ? { 'cf-connecting-ip': cf } : {} });
  assert.equal(await visitorIp(req('::ffff:172.20.0.2', '66.249.66.1'), isProxy), '66.249.66.1', 'from Caddy: the header');
  assert.equal(await visitorIp(req('127.0.0.1', '66.249.66.1'), isProxy), '66.249.66.1', 'from this container: the header');
  assert.equal(await visitorIp(req('172.20.0.9', '66.249.66.1'), isProxy), '172.20.0.9', 'another container: its own address');
  assert.equal(await visitorIp(req('::ffff:172.20.0.9'), isProxy), '172.20.0.9', 'no header: the socket address');
  assert.equal(looks, 1, 'Caddy looked up once a minute');
  t = 61_000; await isProxy('172.20.0.2');
  assert.equal(looks, 2);
});

test('a Sales person\'s own domain never uses the page store, by the same rule as the site', async () => {
  const site = await import('../src/features/staff-pages/model.ts');
  const ours = ['buybackprogram.ca'];
  for (const [h, want] of [['buybackprogram.ca', null], ['www.buybackprogram.ca:443', null], ['sky.example.org', 'sky.example.org'], ['SKY.example.org.', 'sky.example.org'], ['notbuybackprogram.ca', 'notbuybackprogram.ca'],
    ['buybackprogram.ca.example.org', 'buybackprogram.ca.example.org'], ['127.0.0.1:3000', null], ['localhost:3000', null], ['app.internal', null], ['', null], [undefined, null]]) {
    assert.equal(foreignHost(h, ours), want); assert.equal(site.foreignHost(h, ours), want);
  }
});
