#!/usr/bin/env node
// End-to-end smoke against a running build (CI step "Smoke and contract test", and locally before every push).
// It walks the release 1 acceptance list over HTTP: quote from the price table, sell request, emails (fake sender),
// the seller's page, search pages and the gate, robots and sitemap, the security layer, the internal API, and every
// portal page as Admin, Sales and Intake with a signed session.
//   SMOKE_BASE=http://localhost:3107 DATABASE_URL=... SESSION_SECRET=... INTERNAL_KEY_ID=... INTERNAL_KEY_SECRET=... TICK_SECRET=... node scripts/smoke.mjs
import net from 'node:net';
import { execFile } from 'node:child_process';
import postgres from 'postgres';
import { signRequest } from '@almash/kit/src/internal/sign.ts';
import { cookieName, newSession, seal } from '@almash/kit/src/sso/session.ts';
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { nearDuplicates } from '../src/lib/seo/near-duplicate.ts';

const BASE = (process.env.SMOKE_BASE ?? 'http://localhost:3000').replace(/\/$/, '');
const e = process.env;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
let failed = 0, passed = 0;
const ok = (name, cond, detail = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); } };
const get = (path, headers = {}) => fetch(BASE + path, { redirect: 'manual', headers: { 'user-agent': UA, ...headers } });
const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { 'user-agent': UA, 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) });
const sql = postgres(e.SMOKE_PGURL ?? e.DATABASE_URL, { max: 1, onnotice: () => undefined });
// this script works every lead at once: no turns in Sales (0182, tested in tests/e2e/lead-waves.spec.ts)
await sql`update app.setting set value = '0'::jsonb where key = 'lead_turn_minutes'`;
const run = Date.now().toString(36);

// 1. health and the security layer
const h = await (await get('/api/health')).json();
ok('health is ok and the schema matches the database', h.ok && h.schema === h.db_schema, JSON.stringify(h));
const home = await get('/');
const html = await home.text();
ok('home answers 200', home.status === 200, String(home.status));
ok('every response carries the schema marker', home.headers.get('x-almash-schema') === h.schema);
ok('nonce CSP and security headers are set', /nonce-/.test(home.headers.get('content-security-policy') ?? '') && home.headers.get('x-content-type-options') === 'nosniff' && !!home.headers.get('strict-transport-security'));
const searchIdx = await fetch(`${BASE}/api/search/index`).then(async (r) => ({ status: r.status, robots: r.headers.get('x-robots-tag'), j: await r.json().catch(() => ({})) }));
ok('the search list answers with pages, noindex', searchIdx.status === 200 && /noindex/.test(searchIdx.robots ?? '') && Array.isArray(searchIdx.j.items) && searchIdx.j.items.some((i) => i.h === '/devices'), JSON.stringify(searchIdx).slice(0, 120));
ok('exactly one h1 on the home page', (html.match(/<h1[\s>]/g) ?? []).length === 1);
ok('nothing third-party is loaded on the home page', !/<script[^>]+src="https?:\/\/(?!challenges\.cloudflare\.com)/.test(html) && !/vercel|googletagmanager|google-analytics|facebook\.net/.test(html));
ok('the old anchors are kept', ['id="estimator"', 'id="how-it-works"', 'id="get-offer"', 'id="business-sales"', 'id="faq"', 'id="contact"'].every((a) => html.includes(a)));
ok('unverified stats and testimonials are gone', !/10,000\+|500\+ Happy|Happy Sellers/.test(html));
ok('a cross-site form post is refused', (await post('/api/lead', { kind: 'contact' }, { origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' })).status === 403);
ok('a crawler gets no portal page', (await get('/staff', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })).status === 403);
const anon = await get('/staff');
ok('a visitor is sent to the hub sign-in', [302, 307].includes(anon.status) && (anon.headers.get('location') ?? '').includes('/sso/start'), `${anon.status} ${anon.headers.get('location')}`);
const start = await get('/sso/start?next=/staff/leads');
ok('sign-in starts at the hub with a state cookie', start.status === 302 && /\/sso\/authorize\?biz=buyback/.test(start.headers.get('location') ?? '') && /__Host-buyback_sso=/.test(start.headers.get('set-cookie') ?? ''));
ok('a callback with no state is refused', (await get('/sso/callback?code=abc&state=x')).status === 403);

// 2. quote from the price table, then the sell request
const table = (await sql`select dp.price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and dp.storage = '128GB' and dp.condition = 'good'`)[0].price_cents;
const quotes = async (...items) => (await post('/api/quote/list', { items })).json();
const q = (await quotes({ model: 'iphone-13', storage: '128GB', condition: 'good', carrier_locked: false, quantity: 1, unit_price_cents: 999900 })).lines[0];
ok('the estimator returns the price-table price', q.ask_us === false && q.unit_price_cents === table, JSON.stringify(q));
const mixed = await quotes({ model: 'iphone-13', storage: '128GB', condition: 'good', quantity: 2 }, { model: 'other', storage: '128GB', condition: 'good', quantity: 1 });
ok('a model with no active price shows ask us and is not in the total', mixed.lines[1].ask_us === true && mixed.total_cents === 2 * table && mixed.devices === 3, JSON.stringify(mixed));
ok('a malformed quote request is refused', (await post('/api/quote/list', { items: [{ model: 'x; drop', storage: '1', condition: 'good', quantity: 1 }] })).status === 400);
const email = `smoke-${run}@example.test`, phone = `+1555010${String(Date.now()).slice(-4)}`;
const leadRes = await post('/api/lead', { kind: 'sell', name: 'Smoke Seller', email, phone, quote_id: q.quote_id, route: 'mail', heard_from: 'Google search', utm: { source: 'google', medium: 'organic' } });
const lead = await leadRes.json();
ok('a sell request is saved', leadRes.status === 201 && lead.ok && lead.token?.length >= 32, JSON.stringify(lead));
ok('a form with no contact is refused in plain words', (await (await post('/api/lead', { kind: 'contact', name: 'No Contact', message: 'hi' })).json()).message?.includes('email address or a phone number'));
ok('the honeypot saves nothing', (await (await post('/api/lead', { kind: 'contact', name: 'Bot', email: `bot-${run}@example.test`, website: 'http://spam.example.test' })).json()).id === '');
const bulk = await (await post('/api/lead', { kind: 'bulk', name: 'Smoke Buyer', email: `bulk-${run}@example.test`, company: 'Example Dental Group', device_count: '26 to 50' })).json();
ok('a bulk enquiry is saved', bulk.ok === true);
const mine = await get(`/my-request/${lead.token}`);
const mineHtml = await mine.text();
ok('the request page offers to accept the quote at once', mineHtml.includes('Accept this quote'));
ok('the seller page shows the request and the quote, and is noindex', mine.status === 200 && mineHtml.includes('iPhone 13') && /noindex/.test(mineHtml + (mine.headers.get('x-robots-tag') ?? '')));
const listLead = await (await post('/api/lead', { kind: 'sell', name: 'Smoke List', email: `list-${run}@example.test`, items: mixed.lines, route: 'mail' })).json();
const listHtml = listLead.token ? await (await get(`/my-request/${listLead.token}`)).text() : '';
ok('a list of devices is one request with each device on its page', listLead.ok === true && listHtml.includes('iPhone 13') && listHtml.includes('Ask us') && !listHtml.includes('Accept this quote'), JSON.stringify(listLead));
const watch = await (await post('/api/price-watch', { email: `watch-${run}@example.test`, model: 'iphone-13', storage: '128GB', condition: 'good' })).json();
ok('a price alert is saved', watch.ok === true, JSON.stringify(watch));
ok('a wrong price alert link stops nothing', (await get('/price-alerts/' + 'a'.repeat(64))).status === 404);
ok('a wrong request link is a 404', (await get('/my-request/' + 'a'.repeat(40))).status === 404);

// 3. the tick sends the emails in the brand theme
const tick = await fetch(BASE + '/api/tick', { method: 'POST', headers: { authorization: `Bearer ${e.TICK_SECRET}` } });
const tj = await tick.json();
ok('the minute tick runs every due job', tick.status === 200 && tj.ok, JSON.stringify(tj));
ok('the tick refuses a wrong secret', (await fetch(BASE + '/api/tick', { method: 'POST', headers: { authorization: 'Bearer nope' } })).status === 401);
const mail = await sql`select code, status, subject, html, from_address from app.notification_outbox where to_address = ${email}`;
ok('the seller got sell_request_received, sent, in the BuyBack theme', mail.length === 1 && mail[0].status === 'sent' && mail[0].subject.includes('iPhone 13') && mail[0].html.includes('BuyBack<span') && /buybackprogram\.ca>$/.test(mail[0].from_address), JSON.stringify(mail.map((m) => [m.code, m.status])));
ok('the email carries the quote and no unfilled tag', mail[0]?.html.includes(`$${Math.round(table / 100)}`) && !mail[0]?.html.includes('{{'));
const u = await sql`select app.unsubscribe_email(${`unsub-${run}@example.test`})`; void u;

// 4. search pages and the gate
const worth = await get('/worth/iphone-13'); const wh = await worth.text();
ok('a worth page answers 200 with its canonical, Product, Breadcrumb and FAQ markup', worth.status === 200 && /rel="canonical" href="[^"]*\/worth\/iphone-13"/.test(wh) && wh.includes('"@type":"Product"') && wh.includes('BreadcrumbList') && wh.includes('FAQPage'));
ok('the worth page shows the table price', wh.includes(`$${Math.round(table / 100)}`));
// REQ-012: one page per "sell my X in city". A place the grid holds answers a permanent redirect to its /offer page, in one hop.
const twin = await get('/sell/iphone-13/toronto');
ok('a sell page of a grid place redirects for good to its offer page', twin.status === 308 && (twin.headers.get('location') ?? '').endsWith('/offer/iphone-13/in/canada-ontario-toronto'), `${twin.status} ${twin.headers.get('location')}`);
// clarington and lakeshore are not in the grid (@almash/kit/world-places), so their /sell pages are their own; every page is offered to search (almash REQ-134)
const place = await get('/sell/iphone-13/clarington'); const ph = await place.text();
ok('a place page answers 200, says index and names itself as canonical', place.status === 200 && !/noindex/.test(ph) && /rel="canonical" href="[^"]*\/sell\/iphone-13\/clarington"/.test(ph));
ok('a place page names its area from the kit place set', ph.includes('Clarington') && (await (await get('/sell/iphone-13/bradford-west-gwillimbury')).text()).includes('Simcoe'));
ok('an upper-tier place has no page', (await get('/business/simcoe')).status === 404);
const syn = await get('/sell/13-pro-max/toronto');
ok('a synonym address answers a permanent redirect in one hop', [301, 308].includes(syn.status) && (syn.headers.get('location') ?? '').endsWith('/offer/iphone-13-pro-max/in/canada-ontario-toronto'), `${syn.status} ${syn.headers.get('location')}`);
const nat = await get('/sell/iphone-13');
ok('the national sell address redirects to the worth page', [301, 308].includes(nat.status) && (nat.headers.get('location') ?? '').endsWith('/worth/iphone-13'));
// no soft 404s (docs/almash-port/design-rules-reels.md, HTTP status): a real 404 status, never a 200 not-found page
for (const p of ['/sell/iphone-13/atlantis', '/worth/no-such-model', '/no-such-page', '/worth/iphone-13/128gb/mint', '/blog/no-such-post-here', '/sell-iphone/atlantis']) ok(`${p} is a real 404`, (await get(p)).status === 404);
const one = await (await get('/worth/iphone-13/128gb/good')).text();
ok('a single storage and condition page is offered to search', !/noindex/.test(one));
const robots = await (await get('/robots.txt')).text();
ok('robots.txt closes the portals and the API and lists the sitemap', ['Disallow: /staff', 'Disallow: /admin', 'Disallow: /api/', 'Disallow: /internal/'].every((l) => robots.includes(l)) && /Sitemap: .*\/sitemap\.xml/.test(robots));
const sm = await (await get('/sitemap.xml')).text();
ok('the sitemap lists the models and no private page', sm.includes('/worth/iphone-13<') && !sm.includes('/staff') && !sm.includes('/worth/other<'));
// REQ-012: a page per device type with the table's prices, and every offer on every page but home and the shop
const typePage = await get('/sell-iphone'); const typeHtml = await typePage.text();
ok('a device type page answers 200 with its canonical, the table price and a link to each model', typePage.status === 200 && /rel="canonical" href="[^"]*\/sell-iphone"/.test(typeHtml) && typeHtml.includes('href="/worth/iphone-13"') && sm.includes('/sell-iphone<') && /\$\d/.test(typeHtml));
ok('the offer bar is on a content page, not on home or the shop', [typeHtml, wh].every((h) => h.includes('data-offers')) && !(await (await get('/')).text()).includes('data-offers') && !(await (await get('/shop')).text()).includes('data-offers'));
// the grid pages (almash REQ-071): built when asked, each in one sitemap file, a real 404 for an unknown address, sitemap index by file
const gridOk = await (await get('/offer/iphone-13/in/canada-ontario-toronto')).text();
ok('a grid page in a Canadian place renders with its h1 and canonical', /<h1[^>]*>[^<]*iPhone 13[^<]*Toronto/.test(gridOk) && /rel="canonical" href="[^"]*\/offer\/iphone-13\/in\/canada-ontario-toronto"/.test(gridOk));
const gridFar = await (await get('/offer/iphone-13/in/france-ile-de-france')).text();
{ const m = await get('/trade-in/iphone15/for/students/in/france-new-aquitaine-blaye'), to = m.headers.get('location') ?? ''; ok('an older word, another name of a model and a retired place settle in one permanent redirect', m.status === 308 && to.endsWith('/offer/iphone-15/for/students/in/france-new-aquitaine'), `${m.status} ${to}`); }
ok('a grid page for a place we do not buy from says coming soon and is offered to search', /coming soon/i.test(gridFar) && !/noindex/.test(gridFar));
for (const v of ['trade-in', 'cash-for']) { const m = await get(`/${v}/iphone-13/in/canada-ontario-toronto`); ok(`a ${v} address moves for good to the offer page`, m.status === 308 && (m.headers.get('location') ?? '').endsWith('/offer/iphone-13/in/canada-ontario-toronto'), `${m.status} ${m.headers.get('location')}`); }
for (const p of ['/offer/iphone-13/in/atlantis', '/offer/iphone-13', '/offer/no-such-model/in/canada', '/offer/iphone-13/for/pirates', '/in/atlantis']) ok(`${p} is a real 404`, (await get(p)).status === 404);
ok('a place hub renders', (await get('/in/canada-ontario-toronto')).status === 200);
const gridIdx = await (await get('/sitemap-grid.xml')).text();
ok('the grid sitemap is an index of files', gridIdx.includes('<sitemapindex') && gridIdx.includes('/sitemaps/places-1.xml') && gridIdx.includes('/sitemaps/core-1.xml'));
ok('a grid sitemap file lists offer pages', (await (await get('/sitemaps/core-1.xml')).text()).includes('/offer/'));
{ const [bad, out] = await new Promise((done) => execFile(process.execPath, ['node_modules/@almash/kit/bin/sitemap-check.mjs', BASE, '--per-kind=3'], { encoding: 'utf8' }, (err, stdout, stderr) => done([err, stdout + stderr])));
  ok('pages drawn from every kind of sitemap file answer 200, say index and name themselves', !bad, out.slice(-600)); if (!bad) console.log(out.trim().split('\n').at(-1)); }
ok('robots lists the grid sitemap', /Sitemap: .*\/sitemap-grid\.xml/.test(robots));
ok('llms.txt is served', (await (await get('/llms.txt')).text()).startsWith('# BuyBack Program'));
ok('the share image is a PNG (REQ-090)', (await get('/og?title=Test')).headers.get('content-type') === 'image/png');
// the origin page store and the near-duplicate check (SEO_PAGES.md sections 2 and 3)
if (e.SMOKE_ENTRY === '1') {
  const a = await get('/worth/iphone-14'), b = await get('/worth/iphone-14');
  const na = /nonce="([^"]+)"/.exec(await a.text())?.[1], nb = /nonce="([^"]+)"/.exec(await b.text())?.[1];
  ok('a programmatic page is rendered once and then served from the page store', a.headers.get('x-page-cache') === 'miss' && b.headers.get('x-page-cache') === 'hit', `${a.headers.get('x-page-cache')} ${b.headers.get('x-page-cache')}`);
  ok('a kept page gets a fresh nonce in the page and the policy', !!na && !!nb && na !== nb && (b.headers.get('content-security-policy') ?? '').includes(`'nonce-${nb}'`));
  ok('the page store sends the edge cache rule', /s-maxage=86400/.test(b.headers.get('cache-control') ?? ''));
  ok('a query string or a session skips the page store', !(await get('/worth/iphone-14?x=1')).headers.get('x-page-cache') && !(await get('/worth/iphone-14', { cookie: 'bb_seller=x' })).headers.get('x-page-cache'));
  ok('a 404 is passed on and not kept', (await get('/worth/no-such-model-2')).status === 404 && (await get('/worth/no-such-model-2')).status === 404);
}
{
  const urls = [...sm.matchAll(/<loc>[^<]*?(\/(?:worth|sell|business)\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  // models with a price today, and one page per industry: a model without one says "ask us" in the same words as its sisters
  const priced = new Set((await sql`select m ->> 'slug' as slug from jsonb_array_elements(app.catalogue() -> 'types') t, jsonb_array_elements(t -> 'models') m where m ->> 'top_cents' is not null`).map((r) => r.slug));
  const seen = new Set(), pages = new Map(), own = urls.filter((u) => { const m = /^\/business\/sell-[a-z-]+\/(.+)$/.exec(u); return m ? !seen.has(m[1]) && seen.add(m[1]) : priced.has(u.split('/')[2]) || !u.startsWith('/worth/'); });
  for (const u of own.slice(0, 120)) pages.set(u, await (await get(u)).text());
  const dup = nearDuplicates(pages), pairs = (pages.size * (pages.size - 1)) / 2;
  ok('indexable programmatic pages: near-duplicates (MinHash 0.5) under 1% of pairs', pages.size >= 10 && dup.length <= pairs * 0.01, `${pages.size} pages, ${dup.length} of ${pairs} pairs, e.g. ${dup.slice(0, 3).map((d) => `${d.a}~${d.b} ${d.similarity.toFixed(2)}`).join(', ')}`);
}
const titles = new Map();
for (const p of ['/', '/devices', '/shop', '/business', '/business/toronto', '/blog', '/careers', '/privacy', '/terms', '/about', '/how-it-works', '/faq', '/contact', '/sign-in', '/worth/iphone-14', '/worth/ipad-mini-7']) {
  const r = await get(p); const t = await r.text(); const title = /<title>([^<]*)<\/title>/.exec(t)?.[1] ?? '';
  ok(`${p} answers 200 with one h1 and a title`, r.status === 200 && (t.match(/<h1[\s>]/g) ?? []).length === 1 && title.length >= 15, `${r.status} "${title}"`);
  ok(`${p} has a unique title`, !titles.has(title), titles.get(title)); titles.set(title, p);
  ok(`${p} has no long dash in its copy`, !/[\u2014\u2013]/.test(t.replace(/<script[\s\S]*?<\/script>/g, '')));
}

// 5. first-party beacon and live visitors
const sid = crypto.randomUUID(), vid = crypto.randomUUID();
ok('the beacon accepts a page view', (await post('/api/t', { sid, vid, consent: 'analytics', device: 'desktop', landing: '/worth/iphone-13', utm: { source: 'smoke' }, events: [{ k: 'page_view', p: '/worth/iphone-13' }, { k: 'quote_seen', p: '/', d: { model: 'iphone-13' } }] })).status === 204);
ok('the visit is stored with its source', (await sql`select utm ->> 'source' s from app.visitor_session where sid = ${sid}`)[0]?.s === 'smoke');

// 6. the internal API for the hub
const signed = (path, method = 'GET', body = '') => fetch(BASE + path, { method, body: body || undefined, headers: { 'content-type': 'application/json', ...signRequest({ keyId: e.INTERNAL_KEY_ID, secret: e.INTERNAL_KEY_SECRET, method, pathAndQuery: path, body }) } });
ok('an unsigned internal call is refused', (await get('/internal/v1/health')).status === 401);
const ih = await (await signed('/internal/v1/health')).json();
ok('the signed health call answers with the schema', ih.data?.biz === 'buyback' && ih.data.schema === h.schema);
const il = await (await signed('/internal/v1/leads?limit=1')).json();
ok('leads are listed for the hub, one page at a time', il.data?.length === 1 && il.next_cursor);
const look = await (await signed(`/internal/v1/customers/lookup?phone=${encodeURIComponent(phone)}`)).json();
ok('a caller on a lead is matched for the shared line', look.data?.found === true && look.data.items[0].kind === 'lead');
ok('an unknown caller is not matched', (await (await signed('/internal/v1/customers/lookup?phone=%2B15550109999')).json()).data?.found === false);
const mc = await (await signed('/internal/v1/comms/missed-call', 'POST', JSON.stringify({ phone: '+15550108888' }))).json();
ok('a missed call from an unknown number makes a call-back to-do', !!mc.data?.todo_id);
ok('the hub can revoke a session', (await signed('/internal/v1/staff/revoke', 'POST', JSON.stringify({ sid: 'smoke-revoked' }))).status === 200);

// 7. the portal, crawled as every role with a signed session
const session = async (label, role) => {
  const id = (await sql`select md5(${'smoke:' + label})::uuid id`)[0].id;
  await sql`select app.staff_sign_in(${sql.json({ id, email: `smoke-${label}@example.test`, name: `Smoke ${label}`, role, sid: `smoke-${label}` })})`;
  const now = Math.floor(Date.now() / 1000);
  return { id, cookie: `${cookieName('buyback')}=${await seal(newSession({ sid: `smoke-${label}-${run}`, sub: id, role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), e.SESSION_SECRET)}` };
};
const admin = await session('admin', 'admin'), sales = await session('sales', 'sales'), intake = await session('intake', 'intake');
const leadId = (await sql`select id from app.lead where email = ${email}`)[0].id;
const ALL = ['/staff', '/staff/todos', '/staff/alerts', '/staff/activity', '/staff/bug-reports', '/staff/guide', '/staff/academy', '/staff/agents'];
const SALES = ['/staff/leads', '/staff/leads?scope=pool', `/staff/leads/${leadId}`, '/staff/prices', '/staff/prices?type=ipad', '/staff/market-prices', '/staff/quotes', '/staff/visitors', `/staff/visitors?vid=${vid}`];
const ADMIN = ['/admin', '/admin/settings', '/admin/health', '/admin/self-healing', '/admin/agents', '/admin/seo', '/admin/academy', '/admin/deck', '/admin/market-prices'];
for (const p of [...ALL, ...SALES, ...ADMIN]) { const r = await get(p, { cookie: admin.cookie }); const t = await r.text(); ok(`Admin: ${p} answers 200`, r.status === 200 && t.includes('<h1'), String(r.status)); ok(`Admin: ${p} is noindex`, /noindex/.test((r.headers.get('x-robots-tag') ?? '') + t)); }
for (const p of [...ALL, ...SALES]) ok(`Sales: ${p} answers 200`, (await get(p, { cookie: sales.cookie })).status === 200);
for (const p of ADMIN) ok(`Sales: ${p} is closed`, [302, 307].includes((await get(p, { cookie: sales.cookie })).status));
// What's new and Report a bug fit a phone (REQ-055): the kit check opens both dialogs at 360 and 1440 px, as every staff role
// (run as a child process, not spawnSync: a blocked event loop lets the server close idle keep-alive sockets)
const widgetsFit = async (label, who) => { const w = await new Promise((done) => execFile('node', ['node_modules/@almash/kit/bin/portal-widgets-width.mjs', '--page', '/staff'], { env: { ...process.env, BASE_URL: BASE, PORTAL_COOKIE: who.cookie, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1' } }, (err, stdout, stderr) => done({ status: err ? 1 : 0, out: `${stdout}${stderr}`.trim().slice(0, 600) }))); ok(`${label}: What's new and Report a bug fit a phone at 360 px`, w.status === 0, w.out); };
for (const [label, who] of [['Admin', admin], ['Sales', sales], ['Intake', intake]]) await widgetsFit(label, who);
for (const p of ALL) ok(`Intake: ${p} answers 200`, (await get(p, { cookie: intake.cookie })).status === 200);
for (const p of [...SALES.slice(0, 1), ...ADMIN.slice(0, 1)]) ok(`Intake: ${p} is closed`, [302, 307].includes((await get(p, { cookie: intake.cookie })).status));
const detail = await (await get(`/staff/leads/${leadId}`, { cookie: sales.cookie })).text();
ok('Sales see a masked number until they claim the lead', detail.includes('•••') && !detail.includes(phone));
ok('the lead shows where it came from', detail.includes('google'));
await sql`select app.staff_suspend(${sales.id}, false)`;
ok('a suspended person loses access within one request', [302, 307].includes((await get('/staff', { cookie: sales.cookie })).status));
await sql`select app.staff_suspend(${sales.id}, true)`;
ok('a tampered session cookie is refused', [302, 307].includes((await get('/staff', { cookie: admin.cookie.slice(0, -3) + 'abc' })).status));
ok('the live endpoint is staff only', (await get('/api/live?t=leads')).status === 401 && (await get('/api/live?t=leads', { cookie: admin.cookie })).status === 200);

// 8. release 2: offer, accept and sign, intake, ID, payout, over HTTP where a person or the hub would use it
const finance = await session('finance', 'finance');
await widgetsFit('Finance', finance);
const j = (o) => sql.json(o);
const sellRow = async (who, call, name, p = {}) => (await sql`select app.door(${who.id}, 'aal2', ${call}, ${name}, ${j(p)}) r`)[0].r;
await sql`update app.lead set owner_id = ${sales.id} where id = ${leadId}`;
const offer = await sellRow(sales, 'staff_do', 'offer_create', { lead_id: leadId });
await sellRow(sales, 'staff_do', 'offer_send', { id: offer.id });
// the offer email goes out while the offer is open: one that waits until it is answered is not sent (0169)
await fetch(BASE + '/api/tick', { method: 'POST', headers: { authorization: `Bearer ${e.TICK_SECRET}` } });
const sale = (await sql`select id, token, code, offer_cents from app.sale where id = ${offer.id}`)[0];
const salePage = await get(`/sale/${sale.token}`); const sh = await salePage.text();
ok('the offer page shows the price, the signing form and is noindex', salePage.status === 200 && sh.includes(`$${Math.round(sale.offer_cents / 100)}`) && sh.includes('Accept and sign') && sh.includes('Full legal name') && /noindex/.test(sh + (salePage.headers.get('x-robots-tag') ?? '')));
ok('a crawler gets no sale page', (await get(`/sale/${sale.token}`, { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })).status === 403);
ok('a wrong sale link is a 404', (await get('/sale/' + 'b'.repeat(40))).status === 404);
ok('there is no bill of sale before signing', (await get(`/sale/${sale.token}/bill-of-sale`)).status === 404);
await sql`select app.seller_act(${sale.token}, null, null, 'accept', ${j({ name: 'Smoke Q Seller', address: { line1: '1 Example St', city: 'Toronto', province: 'ON', postal: 'M5V 1A1' }, payout_method: 'etransfer', payout_detail: email, declares: { owner: true, not_stolen: true, signed_out: true, truthful: true } })})`;
const pdf = await get(`/sale/${sale.token}/bill-of-sale`); const pdfBytes = Buffer.from(await pdf.arrayBuffer());
ok('the signed bill of sale downloads as a certified PDF', pdf.status === 200 && pdf.headers.get('content-type') === 'application/pdf' && pdfBytes.subarray(0, 5).toString() === '%PDF-' && pdfBytes.includes('Smoke Q Seller') && pdfBytes.includes(sale.code) && pdfBytes.toString('latin1').trimEnd().endsWith('%%EOF'));
const slip = await (await get(`/sale/${sale.token}/slip`)).text();
ok('the packing slip carries the code and its barcode', slip.includes(sale.code) && slip.includes('<svg') && slip.includes('Barcode for'));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const upload = async (fields, bytes, headers = {}) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); f.set('file', new Blob([bytes], { type: 'image/png' }), 'evil.exe'); return fetch(BASE + '/api/upload', { method: 'POST', body: f, headers: { 'user-agent': UA, origin: BASE, ...headers } }); };
ok('an upload that is not an image is refused by its bytes', (await upload({ kind: 'id_front', token: sale.token }, Buffer.from('MZ this is not a picture'))).status === 422);
ok('an upload with a wrong link is refused', (await upload({ kind: 'id_front', token: 'c'.repeat(40) }, png)).status === 404);
ok('a seller cannot upload an inspection photo', (await upload({ kind: 'intake_photo', token: sale.token }, png)).status === 422);
const unread = await upload({ kind: 'id_front', token: sale.token }, png), why = await unread.json();
ok('an ID photo nobody can read is asked for again at once, with the reason', unread.status === 422 && /too small to read/.test(why.message), JSON.stringify(why));
const idUp = await (await upload({ kind: 'id_front', token: sale.token }, png)).json();
ok('the seller uploads an ID photo by private link', idUp.ok === true && !!idUp.id, JSON.stringify(idUp));
ok('the ID image is closed to the seller link, to Sales and to Intake, and open to Finance', (await get(`/files/${idUp.id}?t=${sale.token}`)).status === 404 && (await get(`/files/${idUp.id}`, { cookie: sales.cookie })).status === 404 && (await get(`/files/${idUp.id}`, { cookie: intake.cookie })).status === 404
  && (await get(`/files/${idUp.id}`)).status === 404 && (await get(`/files/${idUp.id}`, { cookie: finance.cookie })).status === 200);
const idq = await (await get('/staff/identity', { cookie: finance.cookie })).text();
ok('the ID review screen shows the signer name beside the image', idq.includes('Smoke Q Seller') && idq.includes(`/files/${idUp.id}`));
await sellRow(finance, 'staff_do', 'identity_review', { id: (await sql`select id from app.identity_check where status = 'pending' and sale_id = ${sale.id}`)[0].id, approve: true });
await sellRow(intake, 'staff_do', 'label_set', { id: sale.id, tracking: '1234567890123456' });
await sellRow(intake, 'staff_do', 'intake_receive', { code: sale.code });
const dev = (await sql`select id from app.sale_device where sale_id = ${sale.id}`)[0].id;
const imei = (() => { const base = '35' + String(Date.now()).slice(-12); let sum = 0; [...base].forEach((c, i) => { let d = Number(c); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; }); return base + String((10 - (sum % 10)) % 10); })();
// this sale is graded with the short grade form (the rule for laptops and bulk lists); section 21 walks the device test
await sql`update app.setting set value = 'false' where key = 'device_test_required'`;
await sellRow(intake, 'staff_do', 'intake_grade', { device_id: dev, condition: 'good', imei, lock_state: 'none', wipe_method: 'factory_reset' });
const photo = await (await upload({ kind: 'intake_photo', sale_id: sale.id, device_id: dev }, png, { cookie: intake.cookie })).json();
ok('Intake adds an inspection photo from the sale page', photo.ok === true, JSON.stringify(photo));
ok('Sales cannot add an inspection photo', (await upload({ kind: 'intake_photo', sale_id: sale.id }, png, { cookie: sales.cookie })).status === 403);
await sellRow(intake, 'staff_do', 'intake_finish', { id: sale.id });
await sql`update app.setting set value = 'true' where key = 'device_test_required'`;
await sellRow(intake, 'staff_do', 'imei_check_set', { device_id: dev, result: 'clear', note: 'Smoke check' });
ok('the seller can open the inspection photo by private link', (await get(`/files/${photo.id}?t=${sale.token}`)).status === 200);
const pay = (await sql`select id, amount_cents from app.payout where sale_id = ${sale.id}`)[0];
ok('the confirmed inspection made the payout due', pay?.amount_cents === sale.offer_cents);
const payPage = await (await get('/staff/payouts', { cookie: finance.cookie })).text();
ok('Finance sees the payout with who to pay', payPage.includes(sale.code) && payPage.includes(email));
await sellRow(finance, 'staff_do', 'payout_prepare', { id: pay.id });
await sellRow(finance, 'staff_do', 'payout_send', { id: pay.id, reference: 'CA' + run.toUpperCase() });
await sellRow(sales, 'staff_do', 'sale_text_send', { id: sale.id, body: 'Your payout is on its way.' });
const tick2 = await (await fetch(BASE + '/api/tick', { method: 'POST', headers: { authorization: `Bearer ${e.TICK_SECRET}` } })).json();
ok('the tick runs the sale timers, the texts and the email outbox', tick2.ok && ['sales', 'texts', 'outbox'].every((n) => tick2.jobs.some((x) => x.name === n && x.ok)), JSON.stringify(tick2.jobs?.filter((x) => !x.ok)));
const mail2 = await sql`select code, status, last_error from app.notification_outbox where to_address = ${email} order by created_at`;
ok('every seller email of the sale was sent in order', ['offer_ready', 'bill_of_sale_signed', 'seller_account_created', 'seller_identity_needed', 'seller_identity_approved', 'device_label_ready', 'device_received', 'device_inspected_ok', 'payout_sent'].every((c) => mail2.some((m) => m.code === c && m.status === 'sent')), JSON.stringify(mail2.filter((m) => m.status !== 'sent').map((m) => [m.code, m.status, m.last_error])));
ok('no email failed to render', (await sql`select count(*)::int n from app.notification_outbox where status = 'failed' and last_error like 'render%'`)[0].n === 0, JSON.stringify(await sql`select code, last_error from app.notification_outbox where status = 'failed' and last_error like 'render%' limit 5`));
const outTexts = await sql`select status, body, error from app.text_outbox where sale_id = ${sale.id}`;
ok('the text left through the gateway signed with a first name and no business name', outTexts.every((t) => t.status === 'sent' && / - Smoke$/.test(t.body) && !/buyback/i.test(t.body)), JSON.stringify(outTexts));
const paid = await (await get(`/sale/${sale.token}`)).text();
ok('the seller page shows paid, with the reference tail only', paid.includes('was sent on') && !paid.includes('CA' + run.toUpperCase()));
const ord = await (await signed('/internal/v1/orders?limit=5')).json();
ok('the hub lists the sale as an order', ord.data?.some((o) => o.number === sale.code && o.kind === 'sale' && o.status_group === 'done' && o.paid_cents === sale.offer_cents), JSON.stringify(ord.data?.[0]));
const look2 = await (await signed(`/internal/v1/customers/lookup?phone=${encodeURIComponent(phone)}`)).json();
ok('the caller is now matched on the sale', look2.data?.items?.some((i) => i.kind === 'sale'));
ok('the hub money days report the payout', (await (await signed('/internal/v1/money/days')).json()).data?.some((d) => d.payouts_cents >= sale.offer_cents));
// seller account: sign-in page, the emailed link page, the portal behind a session
ok('the seller sign-in page answers 200 and is noindex', (await get('/account/sign-in')).status === 200 && /noindex/.test(await (await get('/account/sign-in')).text()));
{ const r = await get('/account'); ok('the account is closed without a session: a real 307 to sign-in, never a streamed 200', r.status === 307 && (r.headers.get('location') ?? '').includes('/account/sign-in'), `${r.status} ${r.headers.get('location')}`); }
const linkTok = (await sql`select vars ->> 'link_token' t from app.notification_outbox where code = 'seller_account_created' and to_address = ${email}`)[0].t;
const linkPage = await (await get(`/account/link/${linkTok}?p=set`)).text();
ok('the account link page offers to choose a password and does not use the link up', linkPage.includes('Choose a password') && (await sql`select app.seller_link_peek(${linkTok}, 'set_password') ok`)[0].ok === true);
ok('a wrong account link says so', (await (await get('/account/link/' + 'd'.repeat(64) + '?p=in')).text()).includes('has been used or has run out'));
const crypto2 = await import('node:crypto');
const rawSess = crypto2.randomBytes(32).toString('base64url');
const sellerId = (await sql`select seller_id from app.sale where id = ${sale.id}`)[0].seller_id;
await sql`select app.seller_session_open(${sellerId}, ${crypto2.createHash('sha256').update(rawSess).digest('hex')}, 'smoke')`;
const sc = { cookie: `bb_seller=${rawSess}` };
const acct = await (await get('/account', sc)).text();
ok('the seller portal lists the sale and what was paid', acct.includes(sale.code) && acct.includes('Paid to you so far'));
ok('the seller opens their sale and their profile', (await get(`/account/sales/${sale.id}`, sc)).status === 200 && (await get('/account/profile', sc)).status === 200);
const otherSale = (await sql`insert into app.sale (code, title, offer_cents, status) values (app.sale_code(), 'Other device', 10000, 'offered') returning id`)[0].id;
ok('a seller cannot open another seller\'s sale', (await get(`/account/sales/${otherSale}`, sc)).status === 404);
await sql`update app.sale set status = 'cancelled' where id = ${otherSale}`;
// the portal pages of release 2, as every role
const R2_ALL = ['/staff/sales', '/staff/sales?view=done', `/staff/sales/${sale.id}`];
for (const [label, who] of [['Admin', admin], ['Sales', sales], ['Intake', intake], ['Finance', finance]]) for (const p of R2_ALL) { const r = await get(p, { cookie: who.cookie }); ok(`${label}: ${p} answers 200`, r.status === 200 && (await r.text()).includes('<h1'), String(r.status)); }
for (const p of ['/staff/intake']) { ok(`Intake: ${p} answers 200`, (await get(p, { cookie: intake.cookie })).status === 200); ok(`Admin: ${p} answers 200`, (await get(p, { cookie: admin.cookie })).status === 200); ok(`Sales: ${p} is closed`, [302, 307].includes((await get(p, { cookie: sales.cookie })).status)); }
for (const p of ['/staff/payouts', '/staff/payouts?view=days', '/staff/payouts?view=sent', '/staff/identity']) { ok(`Finance: ${p} answers 200`, (await get(p, { cookie: finance.cookie })).status === 200); ok(`Admin: ${p} answers 200`, (await get(p, { cookie: admin.cookie })).status === 200); ok(`Intake: ${p} is closed`, [302, 307].includes((await get(p, { cookie: intake.cookie })).status)); }
for (const p of ['/staff/dashboard', '/staff/dashboard?days=7']) { ok(`Sales: ${p} answers 200`, (await get(p, { cookie: sales.cookie })).status === 200); ok(`Finance: ${p} is closed`, [302, 307].includes((await get(p, { cookie: finance.cookie })).status)); }
ok('Finance: the Today page answers 200', (await get('/staff', { cookie: finance.cookie })).status === 200);
const csv = await get('/staff/payouts/export', { cookie: finance.cookie });
ok('Finance downloads the ledger as CSV; Sales cannot', csv.status === 200 && (await csv.text()).includes(sale.code) && (await get('/staff/payouts/export', { cookie: sales.cookie })).status === 404);
const intakeSale = await (await get(`/staff/sales/${sale.id}`, { cookie: intake.cookie })).text();
ok('Intake sees no seller contact or payout details on the sale page', !intakeSale.includes(email) && !intakeSale.includes(phone));
const viewAs = await get(`/admin/sellers/${sellerId}`, { cookie: admin.cookie });
ok('Admin views the portal as the seller, read only; Sales cannot', viewAs.status === 200 && !(await viewAs.text()).includes('Send message') && [302, 307].includes((await get(`/admin/sellers/${sellerId}`, { cookie: sales.cookie })).status));
ok('the lead page shows its offer and the whole person', (await (await get(`/staff/leads/${leadId}`, { cookie: sales.cookie })).text()).includes(sale.code));
ok('the request page now leads to the sale', [302, 307].includes((await get(`/my-request/${lead.token}`)).status));
// 9. the resale shop: staff list a device with a photo, the public shop shows it, a buyer asks for it, sold leaves the shop
for (const [who, c] of [['Admin', admin], ['Sales', sales], ['Intake', intake]]) ok(`${who}: /staff/shop answers 200`, (await get('/staff/shop', { cookie: c.cookie })).status === 200);
const shopNew = (await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'resale_save', ${sql.json({ title: 'iPhone 12', storage: '64GB', condition: 'good', colour: 'Black', price_cents: 32000 })}) r`)[0].r;
const PNG1 = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
const shopUp = (bytes, cookie) => { const fd = new FormData(); fd.set('item_id', shopNew.id); fd.set('file', new File([bytes], 'p.png', { type: 'image/png' })); return fetch(BASE + '/api/shop-photo', { method: 'POST', body: fd, headers: { 'user-agent': UA, origin: BASE, ...(cookie ? { cookie } : {}) } }); };
ok('shop: no sign-in, no photo', (await shopUp(PNG1, '')).status === 401);
ok('shop: a script named .png is refused', (await shopUp(new TextEncoder().encode('<script>alert(1)</script>'), sales.cookie)).status === 422);
ok('shop: Sales add a photo', (await shopUp(PNG1, sales.cookie)).status === 201 && (await sql`select count(*)::int n from app.resale_photo where item_id = ${shopNew.id}`)[0].n === 1);
await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'resale_status', ${sql.json({ id: shopNew.id, to: 'listed' })})`;
const shopUrl = `/shop/${shopNew.number.toLowerCase()}`;
const shopPage = await get(shopUrl); const shopHtml = await shopPage.text();
ok('shop: the device page shows the price, the form and Product data', shopPage.status === 200 && shopHtml.includes('$320') && shopHtml.includes('Ask to buy this device') && /"@type":"Product"/.test(shopHtml), String(shopPage.status));
ok('shop: the shop lists it', (await (await get('/shop')).text()).includes(shopUrl));
ok("shop: the buyers' sitemap lists it, the sellers' one does not (REQ-082)", (await (await get('/buy-sitemaps/base.xml')).text()).includes(shopUrl) && !(await (await get('/sitemap.xml')).text()).includes('/shop') && new RegExp(`rel="canonical" href="[^"]*${shopUrl}"`).test(shopHtml));
const picked = await get('/shop/pick/iphone'), gone = await get('/shop/pick/fridge');
ok('shop: a kind opens the device we pick, an unknown kind the shop (REQ-053)', picked.status === 307 && /^\/shop\/s[0-9]+\?pick=iphone$/.test(picked.headers.get('location') ?? '') && gone.status === 307 && gone.headers.get('location') === '/shop', `${picked.status} ${picked.headers.get('location')} ${gone.headers.get('location')}`);
ok('shop: the tiles show the price, the device says it is our pick', (await (await get('/shop')).text()).includes('/shop/pick/iphone') && (await (await get(`${shopUrl}?pick=iphone`)).text()).includes('Our pick: the lowest price for an iPhone') && !(await (await get(`${shopUrl}?pick=ipad`)).text()).includes('Our pick'));
const pickLead = await post('/api/lead', { kind: 'buy', item: shopNew.number, pick: 'iphone', name: 'Pia Picker', email: `pick-${run}@example.test` });
ok('shop: a request from a pick says another iPhone is fine', pickLead.status < 300 && /or any iPhone at that price$/.test((await sql`select device ->> 'model_name' m from app.lead where email = ${`pick-${run}@example.test`}`)[0]?.m ?? ''), String(pickLead.status));
const photoId = (await sql`select id from app.resale_photo where item_id = ${shopNew.id}`)[0].id;
const pub = await get(`/shop-photo/${photoId}`);
ok('shop: the photo is public while listed', pub.status === 200 && pub.headers.get('content-type') === 'image/png' && pub.headers.get('x-content-type-options') === 'nosniff');
const buy = await post('/api/lead', { kind: 'buy', item: shopNew.number, name: 'Bo Buyer', email: `buy-${run}@example.test`, model_name: 'Something else' });
ok('shop: a buyer asks to buy and Sales get a lead priced from the shop', buy.status === 201 && (await sql`select value_cents from app.lead where email = ${`buy-${run}@example.test`} and kind = 'buy'`)[0]?.value_cents === 32000, String(buy.status));
await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'resale_status', ${sql.json({ id: shopNew.id, to: 'sold' })})`;
ok('shop: a sold device leaves the shop and its photo is private', (await get(shopUrl)).status === 404 && (await get(`/shop-photo/${photoId}`)).status === 404 && (await get(`/shop-photo/${photoId}`, { cookie: sales.cookie })).status === 200);
// 10. bulk deals (release 3): the business inbox for Sales, a bulk deal priced from a pasted list, the company's page and statement
for (const [who, c] of [['Admin', admin], ['Sales', sales]]) ok(`${who}: /staff/business answers 200`, (await get('/staff/business', { cookie: c.cookie })).status === 200);
ok('Intake: /staff/business is closed', [302, 307].includes((await get('/staff/business', { cookie: intake.cookie })).status));
for (const [who, c] of [['Admin', admin], ['Sales', sales]]) ok(`${who}: /staff/outreach answers 200 and says why nothing leaves`, /Nothing leaves: /.test(await (await get('/staff/outreach', { cookie: c.cookie })).text()));
ok('Intake: /staff/outreach is closed', [302, 307].includes((await get('/staff/outreach', { cookie: intake.cookie })).status));
const bulkLead = await post('/api/lead', { kind: 'bulk', name: 'Pat Office', email: `bulkdeal-${run}@example.test`, company: 'Example Clinic', device_count: '26 to 50', device_types: 'iPhones' });
const bulkLeadId = (await sql`select id from app.lead where email = ${`bulkdeal-${run}@example.test`} and kind = 'bulk'`)[0]?.id;
ok('bulk: the business form makes a bulk lead', bulkLead.status === 201 && !!bulkLeadId, String(bulkLead.status));
const bulkId = (await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'bulk_deal_create', ${sql.json({ lead_id: bulkLeadId })}) r`)[0].r.id;
await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'bulk_lines_import', ${sql.json({ id: bulkId, text: 'iPhone 13, 128GB, Good, 12\nPhone 99, 64GB, good, 1' })})`;
const bulkPage = await (await get(`/staff/sales/${bulkId}`, { cookie: sales.cookie })).text();
ok('bulk: the deal page shows the list and the flagged line', bulkPage.includes('Device list') && bulkPage.includes('Model not in the price table'));
await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'bulk_line_set', ${sql.json({ id: (await sql`select id from app.bulk_line where sale_id = ${bulkId} and problem is not null`)[0].id, remove: true })})`;
await sql`select app.door(${sales.id}, 'aal2', 'staff_do', 'offer_send', ${sql.json({ id: bulkId })})`;
const bulkSale = (await sql`select token, status, quantity from app.sale where id = ${bulkId}`)[0];
ok('bulk: the offer goes for the whole list', bulkSale.status === 'offered' && bulkSale.quantity === 12);
const bulkPub = await (await get(`/sale/${bulkSale.token}`)).text();
ok('bulk: the company page asks for the signer\'s role and shows the grouped list', bulkPub.includes('Your role at Example Clinic') && bulkPub.includes('12 x iPhone 13 128GB (Good)'));
ok('bulk: there is no statement before inspection', (await get(`/sale/${bulkSale.token}/statement`)).status === 404);
// 11. growth (release 3): staff and admin pages by role, the chat answers a price from the table, the game, reviews, partners
for (const [who, c] of [['Admin', admin], ['Sales', sales]]) for (const p of ['/staff/inbox', '/staff/inbox/write', '/staff/reviews']) ok(`${who}: ${p} answers 200`, (await get(p, { cookie: c.cookie })).status === 200);
for (const p of ['/staff/inbox', '/staff/inbox/write', '/staff/reviews']) ok(`Intake: ${p} is closed`, [302, 307].includes((await get(p, { cookie: intake.cookie })).status));
ok('Admin: /admin/growth answers 200; Sales cannot', (await get('/admin/growth', { cookie: admin.cookie })).status === 200 && [302, 307].includes((await get('/admin/growth', { cookie: sales.cookie })).status));
const chatCfg = await (await get('/api/chat')).json();
ok('chat: the public chat is on with its greeting', chatCfg.on === true && chatCfg.greeting.length > 10);
const chat1 = await post('/api/chat', { body: 'What do you pay for an iPhone 14?', visitor: 'smoke-visitor-1234' });
const chatTok = (await chat1.json()).token;
const chatView = await (await get(`/api/chat?t=${chatTok}`)).json();
ok('chat: a price question is answered from the price table', chat1.status === 200 && chatView.messages.some((m) => m.sender === 'bot' && /\$\d/.test(m.body)));
await post('/api/chat', { token: chatTok, body: 'When do I get paid?', visitor: 'smoke-visitor-1234' });
const paidView = await (await get(`/api/chat?t=${chatTok}`)).json();
ok('chat: "When do I get paid?" is answered by the FAQ, with no person needed (REQ-012)', paidView.status !== 'waiting' && paidView.messages.some((m) => m.sender === 'bot' && /We pay by/.test(m.body)));
await post('/api/chat', { token: chatTok, body: 'Can you fix the hinge on my garden gate?', visitor: 'smoke-visitor-1234' });
ok('chat: a question outside the FAQ waits for a person', (await (await get(`/api/chat?t=${chatTok}`)).json()).status === 'waiting');
ok('chat: an unknown chat is not found', (await get('/api/chat?t=' + 'a'.repeat(64))).status === 404);
const gcfg = await (await get('/api/game')).json();
ok('game: the config carries no prize', gcfg.on === true && !JSON.stringify(gcfg).includes('cents'));
const play = await (await post('/api/game', { action: 'start', visitor: 'smoke-visitor-game-1' })).json();
ok('game: the database draws a prize under a token', play.ok === true && /^[0-9a-f]{64}$/.test(play.token) && play.prize.label.includes('extra'));
const won = await (await post('/api/game', { action: 'claim', token: play.token, email: `game-${run}@example.test`, first_name: 'Gia' })).json();
ok('game: claiming sends a code and makes a lead', won.ok === true && /^[A-Z0-9]{8}$/.test(won.code) && (await sql`select count(*)::int n from app.lead where email = ${`game-${run}@example.test`} and kind = 'game'`)[0].n === 1);
ok('review: a sale that is not paid has no review page', (await get(`/sale/${bulkSale.token}/review`)).status === 404);
ok('partner: an unknown partner page is not found', (await get('/partner/' + 'b'.repeat(64))).status === 404);
// 12. search pages (release 3): guides, comparisons, site search, the web app manifest
const gl = await get('/guides'); const glHtml = await gl.text();
ok('guides: the list answers 200 and links each guide', gl.status === 200 && glHtml.includes('/guides/find-imei-number'));
const gp = await get('/guides/find-imei-number'); const gpHtml = await gp.text();
ok('guides: a guide answers 200 with one h1 and its models', gp.status === 200 && (gpHtml.match(/<h1/g) ?? []).length === 1 && gpHtml.includes('/worth/'));
ok('guides: an unknown guide is not found', (await get('/guides/no-such-guide')).status === 404);
const cp = await get('/compare/sell-vs-trade-in/iphone-14'); const cpHtml = await cp.text();
ok('compare: the page answers 200 with our prices, the not-affiliated line and FAQ data', cp.status === 200 && /\$\d/.test(cpHtml) && cpHtml.includes('not affiliated') && cpHtml.includes('FAQPage'), String(cp.status));
ok('compare: an unknown way is not found', (await get('/compare/sell-vs-pawn-shop/iphone-14')).status === 404);
ok('compare: the model page links its comparisons', (await (await get('/worth/iphone-14')).text()).includes('/compare/sell-vs-trade-in/iphone-14'));
const sr = await (await get('/search?q=iphone%2014')).text();
ok('search: finds the model page and the result page is not indexed', sr.includes('/worth/iphone-14') && /noindex/.test(sr));
const mf = await get('/manifest.webmanifest');
ok('the web app manifest is served', mf.status === 200 && (await mf.json()).short_name === 'BuyBack');
// 13. risk (release 4): the risk panel for Finance and Admin only
for (const [who, c] of [['Admin', admin], ['Finance', finance]]) ok(`${who}: /staff/risk answers 200`, (await get('/staff/risk', { cookie: c.cookie })).status === 200);
ok('Sales: /staff/risk is closed', [302, 307].includes((await get('/staff/risk', { cookie: sales.cookie })).status));
// 14. access and usage (release 3 part 4): usage and API pages, the connector, OAuth metadata, inbound email, sign-in ways
ok('Admin: /admin/usage and /admin/api answer 200; Sales cannot', (await get('/admin/usage', { cookie: admin.cookie })).status === 200 && (await get('/admin/api', { cookie: admin.cookie })).status === 200 && [302, 307].includes((await get('/admin/usage', { cookie: sales.cookie })).status));
for (const [who, c] of [['Admin', admin], ['Sales', sales], ['Intake', intake], ['Finance', finance]]) { ok(`${who}: /staff/connect answers 200`, (await get('/staff/connect', { cookie: c.cookie })).status === 200); ok(`${who}: /staff/account answers 200`, (await get('/staff/account', { cookie: c.cookie })).status === 200); }
const mcpNo = await post('/api/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
ok('the connector asks for sign-in with the resource metadata', mcpNo.status === 401 && (mcpNo.headers.get('www-authenticate') ?? '').includes('oauth-protected-resource'));
const asMeta = await (await get('/.well-known/oauth-authorization-server')).json();
ok('OAuth metadata names PKCE S256 and the token address', asMeta.code_challenge_methods_supported?.includes('S256') && asMeta.token_endpoint?.endsWith('/api/oauth/token'));
const reg = await (await post('/api/oauth/register', { client_name: 'Smoke assistant', redirect_uris: ['https://assistant.example.test/cb'] })).json();
ok('an assistant can register', typeof reg.client_id === 'string' && reg.client_id.length > 10, JSON.stringify(reg));
ok('the connect page asks a visitor to sign in first', [302, 307].includes((await get(`/oauth/authorize?client_id=${reg.client_id}&response_type=code`)).status));
const tok = (await sql`select (app.api_token_new(${(await sql`select id from app.staff where active and role = 'sales' limit 1`)[0].id}::uuid, 'Smoke key', 'write', null, null)) ->> 'token' t`)[0].t;
const mcp = (body) => post('/api/mcp', body, { authorization: `Bearer ${tok}` });
const tl = await (await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
ok('the connector lists its tools for Sales, not the Admin-only ones', tl.result?.tools?.some((t) => t.name === 'leads_list') && !tl.result.tools.some((t) => t.name === 'usage'));
const pv = await (await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'todo_add', arguments: { title: 'Smoke To do from the connector' } } })).json();
const pid = /preview_id: "([0-9a-f-]{36})"/.exec(pv.result?.content?.[0]?.text ?? '')?.[1];
ok('a change is previewed first and nothing is made', !!pid && (await sql`select count(*)::int n from app.todo where title = 'Smoke To do from the connector'`)[0].n === 0);
await mcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'todo_add', arguments: { title: 'Smoke To do from the connector', confirm: true, preview_id: pid } } });
ok('and made on the confirming call', (await sql`select count(*)::int n from app.todo where title = 'Smoke To do from the connector'`)[0].n === 1);
ok('an unsigned inbound email is refused', (await post('/api/inbound/email', { from: 'x@example.test', text: 'hi' })).status === 403);
const si = await (await get('/account/sign-in')).text();
ok('the sign-in page offers a code by text', si.includes('Text me a code'));
// 15. visitors and messaging (release 3 part 5)
for (const [who, c] of [['Admin', admin], ['Sales', sales]]) ok(`${who}: /staff/live-map answers 200`, (await get('/staff/live-map', { cookie: c.cookie })).status === 200);
ok('Intake: /staff/live-map is closed', [302, 307].includes((await get('/staff/live-map', { cookie: intake.cookie })).status));
{ const map = (c) => get('/api/staff/live-map', c ? { cookie: c.cookie } : {}), mine = await map(sales);
  ok('Sales: the live map answers with its pins', mine.status === 200 && Array.isArray((await mine.json()).pins));
  ok('the live map says no to Intake and to a visitor', (await map(intake)).status === 403 && (await map(null)).status === 401);
  ok("the map's own files are served", (await get('/live-map/world.geojson')).status === 200); }
const pbPhone = `+1555011${String(Date.now()).slice(-4)}`;
const pb = await post('/api/phone-box', { phone: pbPhone, quote_id: q.quote_id, path: '/worth/iphone-13' });
ok('the phone number box makes a call-back lead', pb.status === 201 && (await sql`select count(*)::int n from app.lead where phone = ${pbPhone} and form = 'callback'`)[0].n === 1, String(pb.status));
const ad = await (await get('/api/address?postal=m5v3l9')).json();
ok('the postal code gives the province and the format', ad.province === 'ON' && ad.postal === 'M5V 3L9', JSON.stringify(ad));
ok('an unsigned app message is refused', (await post('/api/webhooks/meta', { object: 'page', entry: [] })).status === 403);
ok('the app subscription check needs the token', (await get('/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1')).status === 403);
// 16. device type and industry pages, social and openings (release 3 part 6)
const ind = await get('/business/sell-ipad/dental-clinics'); const indHtml = await ind.text();
ok('an industry page answers 200 with prices and the bulk form', ind.status === 200 && /\$\d/.test(indHtml) && (indHtml.match(/<h1[\s>]/g) ?? []).length === 1, String(ind.status));
ok('a pair that makes no sense is not found', (await get('/business/sell-macbook/construction')).status === 404);
ok('the business page links the industry pages', (await (await get('/business')).text()).includes('/business/sell-ipad/dental-clinics'));
const tp = await get('/sell-iphone/toronto');
ok('a device type page in a place answers 200', tp.status === 200 && (await tp.text()).includes('/worth/'), String(tp.status));
ok('an unknown place on a type page is not found', (await get('/sell-iphone/no-such-town')).status === 404);
for (const p of ['/admin/growth', '/admin/seo']) ok(`Admin: ${p} answers 200 with the new cards`, (await get(p, { cookie: admin.cookie })).status === 200);
// 17. staff money and rewards (release 4 part 2)
for (const [who, c] of [['Admin', admin], ['Sales', sales], ['Intake', intake], ['Finance', finance]]) ok(`${who}: /staff/scorecard answers 200`, (await get('/staff/scorecard', { cookie: c.cookie })).status === 200);
for (const [who, c] of [['Admin', admin], ['Sales', sales]]) ok(`${who}: /staff/commissions answers 200`, (await get('/staff/commissions', { cookie: c.cookie })).status === 200);
ok('Intake: /staff/commissions is closed', [302, 307].includes((await get('/staff/commissions', { cookie: intake.cookie })).status));
for (const [who, c] of [['Admin', admin], ['Finance', finance]]) ok(`${who}: /staff/money answers 200`, (await get('/staff/money', { cookie: c.cookie })).status === 200);
ok('Sales: /staff/money is closed', [302, 307].includes((await get('/staff/money', { cookie: sales.cookie })).status));
const mon = new Date(); const mkey = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-01`;
const mcsv = await get(`/staff/money/export?month=${mkey}`, { cookie: finance.cookie });
ok('Finance downloads the statement CSV; Sales cannot', mcsv.status === 200 && (await mcsv.text()).startsWith('account,line') && (await get(`/staff/money/export?month=${mkey}`, { cookie: sales.cookie })).status === 404);
const mpdf = await get(`/staff/money/pdf?month=${mkey}`, { cookie: finance.cookie });
ok('the statement PDF is a PDF', mpdf.status === 200 && (await mpdf.text()).startsWith('%PDF'));
ok('Admin: /admin/kpis answers 200', (await get('/admin/kpis', { cookie: admin.cookie })).status === 200);
ok('the assistant button is on staff pages', (await (await get('/staff', { cookie: sales.cookie })).text()).includes('Ask the assistant'));
ok('careers answers 200 with the central careers link when the feed is unreachable', (await (await get('/careers')).text()).includes('https://almash.ca/careers'));

// 18. marketing, media and depth (release 4 parts 4 and 5)
const cnPhone = `+1555012${String(Date.now()).slice(-4)}`;
const cn = await post('/api/call-now', { phone: cnPhone, quote_id: q.quote_id, path: '/worth/iphone-13' });
ok('Call me now makes a call-now lead and rings Sales', cn.status === 201 && (await sql`select count(*)::int n from app.lead l join app.site_call c on c.lead_id = l.id where l.phone = ${cnPhone} and l.form = 'call_now'`)[0].n === 1, String(cn.status));
const frHome = await get('/fr'); const frHtml = await frHome.text();
ok('the French home answers 200 in French with hreflang both ways', frHome.status === 200 && frHtml.includes('lang="fr-CA"') && /hrefLang="en-CA"|hreflang="en-CA"/i.test(frHtml) && /hreflang="fr-CA"/i.test(await (await get('/')).text()));
const frModel = await get('/fr/valeur/iphone-13'); const frmHtml = await frModel.text();
ok('a French model page shows table prices and points back to the English page', frModel.status === 200 && /\d+ \$/.test(frmHtml.replace(/ | /g, ' ')) && /hreflang="en-CA"[^>]*worth\/iphone-13|worth\/iphone-13[^>]*hreflang="en-CA"/i.test(frmHtml), String(frModel.status));
ok('the English model page names its French twin', /hreflang="fr-CA"[^>]*fr\/valeur\/iphone-13|fr\/valeur\/iphone-13[^>]*hreflang="fr-CA"/i.test(await (await get('/worth/iphone-13')).text()));
const frFaq = await get('/fr/faq'); const frFaqHtml = await frFaq.text();
ok('the French FAQ answers 200 in French with FAQ data and hreflang both ways', frFaq.status === 200 && frFaqHtml.includes('lang="fr-CA"') && frFaqHtml.includes('FAQPage') && /hreflang="en-CA"[^>]*\/faq|\/faq[^>]*hreflang="en-CA"/i.test(frFaqHtml) && /hreflang="fr-CA"[^>]*fr\/faq|fr\/faq[^>]*hreflang="fr-CA"/i.test(await (await get('/faq')).text()));
ok('an unknown French model page is not found', (await get('/fr/valeur/no-such-model')).status === 404);
ok('the events page answers 200', (await get('/events')).status === 200);
const evSlug = `smoke-day-${run}`;
await sql`insert into app.marketing_event (slug, title, summary, starts_at, ends_at, place_name, address, town, status) values (${evSlug}, 'Smoke trade-in day', 'Bring your old phones and get paid after a quick check by a person.', now() + interval '2 days', now() + interval '2 days 6 hours', 'Community hall', '1 Example Street', 'Toronto', 'published')`;
const ev = await get(`/events/${evSlug}`); const evHtml = await ev.text();
ok('a published event has its page with Event data', ev.status === 200 && evHtml.includes('"@type":"Event"'), String(ev.status));
ok('a draft or unknown event is not found', (await get('/events/no-such-event')).status === 404);
const feedTok = (await sql`insert into app.listing_channel (name) values ('Smoke feed') returning token`)[0].token;
const feed = await get(`/api/feeds/${feedTok}`);
ok('a price feed by its token lists models with prices', feed.status === 200 && ((await feed.json()).models ?? []).length > 0);
ok('an unknown feed token is not found', (await get('/api/feeds/0123456789abcdef0123456789abcdef')).status === 404);
for (const p of ['/admin/marketing', '/admin/guides']) { ok(`Admin: ${p} answers 200`, (await get(p, { cookie: admin.cookie })).status === 200); ok(`Sales: ${p} is closed`, [302, 307].includes((await get(p, { cookie: sales.cookie })).status)); }
for (const [who, c] of [['Admin', admin], ['Finance', finance]]) ok(`${who}: /staff/model answers 200`, (await get('/staff/model', { cookie: c.cookie })).status === 200);
ok('Sales: /staff/model is closed', [302, 307].includes((await get('/staff/model', { cookie: sales.cookie })).status));
const fcsv = await get('/staff/model/export?sheet=forecast', { cookie: finance.cookie });
ok('Finance downloads the forecast sheet; Sales cannot', fcsv.status === 200 && (await fcsv.text()).startsWith('month,devices') && (await get('/staff/model/export', { cookie: sales.cookie })).status === 404);
ok('a marketing photo that is not approved is not served', (await get('/media/00000000-0000-0000-0000-000000000000')).status === 404);
ok('a touch-up result is not served to Sales', (await get('/staff/photo-edit/00000000-0000-0000-0000-000000000000', { cookie: sales.cookie })).status === 404);
ok('the sitemap lists the French model pages', (await (await get('/sitemap.xml')).text()).includes('/fr/valeur/iphone-13<'));

// 19. the books (release 4 part 6)
for (const [who, c] of [['Admin', admin], ['Finance', finance]]) for (const v of ['tb', 'pl', 'bs', 'gl', 'tax', 'payouts', 'journal']) ok(`${who}: /staff/accounting?view=${v} answers 200`, (await get(`/staff/accounting?view=${v}`, { cookie: c.cookie })).status === 200);
for (const [who, c] of [['Sales', sales], ['Intake', intake]]) ok(`${who}: /staff/accounting is closed`, [302, 307].includes((await get('/staff/accounting', { cookie: c.cookie })).status));
await sql`select app.ledger_tick()`;
const tb = await get('/staff/accounting/export?view=tb&format=csv', { cookie: finance.cookie }); const tbText = await tb.text();
const tot = tbText.split('\n').find((l) => l.startsWith(',Total,')) ?? '';
ok('the trial balance CSV balances', tb.status === 200 && tot.split(',')[2] === tot.split(',')[3], tot);
const lpdf = await get('/staff/accounting/export?view=tax&format=pdf', { cookie: finance.cookie });
ok('the GST/HST return PDF is a PDF', lpdf.status === 200 && (await lpdf.text()).startsWith('%PDF'));
ok('Sales cannot download the books', (await get('/staff/accounting/export?view=tb', { cookie: sales.cookie })).status === 404);
ok('every paid payout is in the books', (await sql`select count(*)::int n from app.payout y where y.kind = 'payout' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || app.payout_key(y.id, y.back_n))`)[0].n === 0);

// 19b. documents to sign (REQ-112): a PDF goes up and out, is signed by its private link, and comes back with its certificate
{ const pdf = await samplePdf(), own = { cookie: intake.cookie }, to = `wes-${run}@example.test`, form = () => { const f = new FormData(); f.set('file', new Blob([Buffer.from(pdf)], { type: 'application/pdf' }), 'pickup.pdf'); f.set('title', `Pickup form ${run}`); f.set('signers', JSON.stringify([{ name: 'Wes Writer', email: to, party_kind: 'other' }])); return f; };
  const upload = (headers) => fetch(`${BASE}/api/staff/sign-doc`, { method: 'POST', headers: { 'user-agent': UA, origin: BASE, ...headers }, body: form() }), state = async () => (await sql`select status from app.sign_doc where id = ${id}`)[0].status;
  const tickNow = () => fetch(BASE + '/api/tick', { method: 'POST', headers: { authorization: `Bearer ${e.TICK_SECRET}` } });
  const up = await upload(own), id = (await up.json()).id, mine = `/api/staff/sign-doc/${id}`;
  const saved = await (await post(mine, { what: 'save', fields: [{ id: 'a', kind: 'signature', who: 'signer', n: 0, page: 1, x: 0.1, y: 0.8, w: 0.3, h: 0.05 }] }, own)).json(), sent = await post(mine, { what: 'send', updated_at: saved.updated_at }, own), sj = await sent.json();
  ok('documents: a PDF is uploaded, saved and sent', up.status === 200 && sent.status === 200 && sj.lost?.length === 0, JSON.stringify([saved, sj]).slice(0, 300));
  ok('documents: nobody else uploads or reads it', (await upload({})).status === 401 && (await get(mine)).status === 401 && (await get(mine, { cookie: finance.cookie })).status === 404 && (await get(`/staff/documents/${id}`, { cookie: sales.cookie })).status === 404);
  const link = /\/sign\/[0-9a-f]{64}/.exec(JSON.stringify((await sql`select vars from app.notification_outbox where to_address = ${to} and code = 'document_to_sign'`)[0]))?.[0] ?? '', file = (await sql`select sent_sha256 h from app.sign_doc where id = ${id}`)[0].h;
  await tickNow();
  const mailed = (await sql`select status, html, vars::text v from app.notification_outbox where to_address = ${to} and code = 'document_to_sign'`)[0];
  ok('documents: the email went out, and the outbox keeps no link', mailed.status === 'sent' && mailed.html === '' && !mailed.v.includes('/sign/'), JSON.stringify(mailed).slice(0, 200));
  const opened = await get(link), page = await opened.text();
  ok('documents: the link opens the page, closed to search engines', opened.status === 200 && /<h1[^>]*>Pickup form/.test(page) && (opened.headers.get('x-robots-tag') ?? '').includes('noindex') && (await get(`/api${link}`)).headers.get('content-type') === 'application/pdf');
  ok('documents: a wrong link shows nothing', /This link does not work/.test(await (await get(`/sign/${'0'.repeat(64)}`)).text()) && (await get(`/api/sign/${'0'.repeat(64)}`)).status === 404 && (await get('/sign/abc')).status === 404);
  const answer = { method: 'typed', signed_name: 'Wes Writer', consent: true, file_sha256: file, values: {} };
  ok('documents: a signature from another website, or without a yes, is refused', (await post(`/api${link}`, answer, { origin: 'https://evil.example.test' })).status === 403 && (await post(`/api${link}`, { ...answer, consent: false })).status >= 400 && await state() === 'sent');
  const done = await post(`/api${link}`, answer); await tickNow();
  const copy = await get(`${mine}?what=signed`, own), codes = (await sql`select string_agg(code, ',' order by code) c from app.notification_outbox where (code = 'staff_document_signed' and vars ->> 'document_title' = ${`Pickup form ${run}`}) or (to_address = ${to} and code = 'document_signed')`)[0].c;
  ok('documents: signed, and the signed copy reaches both', done.status === 200 && await state() === 'signed' && copy.headers.get('content-type') === 'application/pdf' && (await copy.arrayBuffer()).byteLength > 3000 && codes === 'document_signed,staff_document_signed', `${done.status} ${codes}`);
  for (const [who, c] of [['Intake', intake], ['Admin', admin]]) for (const p of ['/staff/documents', `/staff/documents/${id}`]) { const r = await get(p, { cookie: c.cookie }); ok(`${who}: ${p.replace(id, ':id')} shows it`, r.status === 200 && (await r.text()).includes(`Pickup form ${run}`)); } }

// 20. the CarmaCars release 48 port (release 5): disputes, staff access, the restore page, the loader and motion
for (const [who, c] of [['Admin', admin], ['Finance', finance]]) ok(`${who}: /staff/disputes answers 200`, (await get('/staff/disputes', { cookie: c.cookie })).status === 200);
for (const [who, c] of [['Sales', sales], ['Intake', intake]]) ok(`${who}: /staff/disputes is closed`, [302, 307].includes((await get('/staff/disputes', { cookie: c.cookie })).status));
ok('Admin: /admin/staff-access answers 200; Sales cannot', (await get('/admin/staff-access', { cookie: admin.cookie })).status === 200 && [302, 307].includes((await get('/admin/staff-access', { cookie: sales.cookie })).status));
ok('the restore page sends a person with access back to the portal', [302, 307].includes((await get('/staff-restore', { cookie: sales.cookie })).status));
const homeHtml = await (await get('/')).text();
ok('the home page carries the drawn hero mark, the pause control and the route progress bar', homeHtml.includes('data-testid="hero-mark"') && homeHtml.includes('data-testid="motion-pause"') && homeHtml.includes('data-testid="route-progress"'));
const todayHtml = await (await get('/staff', { cookie: sales.cookie })).text();
// a group without its invite link cannot be joined: only an Admin, who can add the link, sees the step
const chatStep = async (c) => (await (await get('/staff', { cookie: c.cookie })).text()).includes('Join the work chats');
ok('Work chats: with no invite link only the Admin sees the step', !todayHtml.includes('Join the work chats') && await chatStep(admin));
await sql`update app.setting set value = '"https://chat.example.test/team"' where key = 'whatsapp_team_group_url'`;
ok('Today shows the Work chats step to staff who have not joined', await chatStep(sales));
await sql`update app.setting set value = '""' where key = 'whatsapp_team_group_url'`;

// 21. device tests (release 5 part 2): the self-test link, its API, the staff device test and who may open it
const dtSeller = (await sql`insert into app.seller (email, name) values (${`smoke-dt-${run}@example.test`}, 'Smoke Tester') returning id`)[0].id;
const dtSale = (await sql`insert into app.sale (code, title, offer_cents, status, seller_id, expires_at, offered_at, contact) values (${'BB-T' + run.toUpperCase().slice(-5).padStart(5, '0')}, 'iPhone 13, 128GB', 30500, 'label_sent', ${dtSeller}, now() + interval '5 days', now(), ${sql.json({ name: 'Smoke Tester', email: `smoke-dt-${run}@example.test` })}) returning id, token`)[0];
const dtDev = (await sql`insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values (${dtSale.id}, 1, (select id from app.device_model where slug = 'iphone-13'), 'iPhone 13', '128GB', 'good', 30500) returning id`)[0].id;
const dtTok = (await sql`select app.seller_act(${dtSale.token}, null, null, 'test_start', '{}'::jsonb) ->> 'token' t`)[0].t;
const dtPage = await get(`/test/${dtTok}`); const dtHtml = await dtPage.text();
ok('the self-test page opens by its link, is not indexed, and names no person', dtPage.status === 200 && /noindex/.test(dtHtml) && dtHtml.includes('Test this iPhone 13') && !dtHtml.includes('Smoke Tester') && !dtHtml.includes(dtSale.token));
ok('a wrong or malformed self-test link answers 404', (await get('/test/00000000000000000000000000000000')).status === 404 && (await get('/test/nope')).status === 404);
ok('a crawler gets no self-test page, and robots closes /test', (await get(`/test/${dtTok}`, { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })).status === 403 && /Disallow: \/test/.test(await (await get('/robots.txt')).text()));
ok('a self-test answer from another site is refused', (await post('/api/device-test', { token: dtTok, item: 'speaker', outcome: 'pass' }, { origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' })).status === 403);
ok('a self-test answer with a wrong link is refused', (await post('/api/device-test', { token: 'f'.repeat(32), item: 'speaker', outcome: 'pass' })).status === 422 && (await post('/api/device-test', { token: '../x', item: 'speaker', outcome: 'pass' })).status === 404);
ok('a self-test answer is saved; a skip without its reason and a staff check are refused', (await post('/api/device-test', { token: dtTok, item: 'speaker', outcome: 'fail', value: { lat: 43.6, note: '<script>' } })).status === 200
  && (await post('/api/device-test', { token: dtTok, item: 'gps', outcome: 'skipped' })).status === 422 && (await post('/api/device-test', { token: dtTok, item: 'id_imei', outcome: 'pass' })).status === 422
  && (await sql`select value from app.checklist_result x join app.checklist_run r on r.id = x.run_id where r.token = ${dtTok} and x.item_key = 'speaker'`)[0].value.lat === undefined);
const shot = async (bytes, token = dtTok) => { const f = new FormData(); f.set('token', token); f.set('item', 'imei_shot'); f.set('file', new Blob([bytes], { type: 'image/png' }), 'shot.png'); return fetch(BASE + '/api/device-test/shot', { method: 'POST', body: f, headers: { 'user-agent': UA, origin: BASE } }); };
ok('a self-test screenshot that is not an image is refused, and so is a wrong link', (await shot(new TextEncoder().encode('<html><script>alert(1)</script></html>'))).status === 422 && (await shot(png, 'e'.repeat(32))).status === 404);
const shotOk = await shot(png);
ok('a self-test screenshot is saved as a file of that sale and read', shotOk.status === 201 && (await sql`select count(*)::int n from app.document where sale_id = ${dtSale.id} and kind = 'test_shot' and by_staff is null`)[0].n === 1);
const dtSalePage = await (await get(`/sale/${dtSale.token}`)).text();
ok('the sale page carries the QR code for the open test', dtSalePage.includes('data-testid="test-qr"') && dtSalePage.includes(`/test/${dtTok}`));
await sql`update app.sale set status = 'received', received_at = now() where id = ${dtSale.id}`;
ok('Intake and Admin open the device test; Sales and Finance are sent away; no session, no page', (await get(`/staff/sales/${dtSale.id}/test/${dtDev}`, { cookie: intake.cookie })).status === 200 && (await get(`/staff/sales/${dtSale.id}/test/${dtDev}`, { cookie: admin.cookie })).status === 200
  && [302, 307].includes((await get(`/staff/sales/${dtSale.id}/test/${dtDev}`, { cookie: sales.cookie })).status) && [302, 307].includes((await get(`/staff/sales/${dtSale.id}/test/${dtDev}`, { cookie: finance.cookie })).status)
  && [302, 307].includes((await get(`/staff/sales/${dtSale.id}/test/${dtDev}`)).status));
ok('a device of another sale is not shown under this sale', (await get(`/staff/sales/${sale.id}/test/${dtDev}`, { cookie: intake.cookie })).status === 404);
await sellRow(intake, 'staff_do', 'intake_test_start', { device_id: dtDev });
ok('the open device test lists its checks, with the seller\'s own result beside the speaker check', await (async () => { const h = await (await get(`/staff/sales/${dtSale.id}/test/${dtDev}`, { cookie: intake.cookie })).text(); return h.includes('data-testid="staff-checklist"') && h.includes('IMEI (dial *#06#)') && h.includes('must pass to buy'); })());
ok('the grade form is closed for a phone', await sellRow(intake, 'staff_do', 'intake_grade', { device_id: dtDev, condition: 'good', imei, lock_state: 'none' }).then(() => false, (e) => /device test/.test(e.message)));

// 22. the security audit of 2026-11-20 (docs/security/AUDIT-2026-11-20.md): the checks that need the running site
await sql`update app.setting set value = '6' where key = 'api_calls_per_minute'`;
await sql`delete from app.rate_limit_hits where key like 'api:%'`;
const batch = (n) => mcp(Array.from({ length: n }, (_, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name: 'today', arguments: {} } })));
const b1 = await batch(3); await sql`delete from app.rate_limit_hits where key like 'api:%'`; const b2 = await batch(20);
ok('the connector limit counts each call of a batch, not each request', b1.status === 200 && b2.status === 429, `${b1.status} ${b2.status}`);
await sql`update app.setting set value = '60' where key = 'api_calls_per_minute'`;
await sql`delete from app.rate_limit_hits where key like 'api:%'`;
const rawRequest = (text) => new Promise((res) => { const u = new URL(BASE); const s = net.connect(Number(u.port || 80), u.hostname, () => s.write(text)); let buf = ''; s.on('data', (c) => { buf += c; }); s.on('end', () => res(buf)); s.on('error', () => res(buf)); setTimeout(() => { s.destroy(); res(buf); }, 4000); });
const smuggle = await rawRequest(`POST /api/lead HTTP/1.1\r\nHost: ${new URL(BASE).host}\r\nContent-Type: application/json\r\nContent-Length: 4\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n0\r\n\r\nGET /staff HTTP/1.1\r\nHost: x\r\n\r\n`);
ok('a request with both a length and chunked encoding is refused, never passed on', /^HTTP\/1\.1 400/.test(smuggle) && !/HTTP\/1\.1 (200|30\d)/.test(smuggle.slice(12)), smuggle.slice(0, 60));
await get('/worth/iphone-13', { 'x-forwarded-host': 'evil.example.test', 'x-forwarded-proto': 'http' });
const kept = await (await get('/worth/iphone-13')).text();
ok('a forged host header never lands in a kept page', !kept.includes('evil.example.test'));
const beaconOk = await post('/api/t', { sid: crypto.randomUUID(), vid: crypto.randomUUID(), events: [{ k: 'page_view', p: '/' }] });
ok('the beacon still answers, inside its hourly limit', beaconOk.status === 204);
ok('the client error log caps what it reads before it masks it', (await post('/api/client-error', { message: 'a@'.repeat(200_000), stack: '1 '.repeat(200_000) })).status === 204);
ok('Intake does not get the seller\'s private link on the sale page', !(await (await get(`/staff/sales/${dtSale.id}`, { cookie: intake.cookie })).text()).includes(dtSale.token)
  && (await (await get(`/staff/sales/${dtSale.id}`, { cookie: sales.cookie })).text()).includes(dtSale.token));

// staff access follows the hub's list, with the messages as the hub sends them (last: it ends the Finance session)
const inside = async () => `${(await get('/staff', { cookie: finance.cookie })).status} ${(await get('/api/live?t=leads', { cookie: finance.cookie })).status}`;
const hubSays = async (what, body) => (await signed(`/internal/v1/staff/${what}`, 'POST', JSON.stringify(body))).status;
const person = { staff_id: finance.id, email: 'smoke-finance@example.test', name: 'Smoke Finance', role: 'finance', functions: [], mv: 2 }, before = await inside();
await sql`update app.staff set suspended_at = now() where id = ${finance.id}`;
const paused = await inside();
ok('a person whose access is paused gets no page and no live updates, and sees the restore page', before === '200 200' && paused === '307 401' && (await get('/staff-restore', { cookie: finance.cookie })).status === 200, `${before} / ${paused}`);
await sql`update app.staff set suspended_at = null where id = ${finance.id}`;
const old = [await hubSays('sync', { ...person, status: 'active' }), await hubSays('sync', { ...person, mv: 1, status: 'ended' }), await hubSays('revoke', { staff_id: finance.id, before: '2026-01-01T00:00:00.123456+00:00' })].join(' '), still = await inside();
ok('an older message, and a revoke of the sessions from before a moment, leave a newer session alone', old === '200 200 200' && still === '200 200', `${old} / ${still}`);
const back = await inside(), out = await hubSays('sync', { ...person, status: 'ended' }), after = await inside();
ok('a person the hub ended is out on the next request', back === '200 200' && out === 200 && after === '307 401', `${back} / ${out} ${after}`);
ok('the hub lets them back in', (await hubSays('sync', { ...person, status: 'active' })) === 200 && (await sql`select active from app.staff where id = ${finance.id}`)[0].active === true);
ok('a revoke by person is taken, a message without a status is not', (await hubSays('revoke', { staff_id: finance.id })) === 200 && (await hubSays('sync', { staff_id: finance.id })) === 400);

await sql.end();
console.log(`\nsmoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
