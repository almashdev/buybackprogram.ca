#!/usr/bin/env node
// End-to-end smoke against a running build (CI step "Smoke and contract test", and locally before every push).
// It walks the release 1 acceptance list over HTTP: quote from the price table, sell request, emails (fake sender),
// the seller's page, search pages and the gate, robots and sitemap, the security layer, the internal API, and every
// portal page as Admin, Sales and Intake with a signed session.
//   SMOKE_BASE=http://localhost:3107 DATABASE_URL=... SESSION_SECRET=... INTERNAL_KEY_ID=... INTERNAL_KEY_SECRET=... TICK_SECRET=... node scripts/smoke.mjs
import postgres from 'postgres';
import { signRequest } from '../packages/kit/src/internal/sign.ts';
import { cookieName, newSession, seal } from '../packages/kit/src/sso/session.ts';

const BASE = (process.env.SMOKE_BASE ?? 'http://localhost:3000').replace(/\/$/, '');
const e = process.env;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
let failed = 0, passed = 0;
const ok = (name, cond, detail = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); } };
const get = (path, headers = {}) => fetch(BASE + path, { redirect: 'manual', headers: { 'user-agent': UA, ...headers } });
const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { 'user-agent': UA, 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) });
const sql = postgres(e.SMOKE_PGURL ?? e.DATABASE_URL, { max: 1, onnotice: () => undefined });
const run = Date.now().toString(36);

// 1. health and the security layer
const h = await (await get('/api/health')).json();
ok('health is ok and the schema matches the database', h.ok && h.schema === h.db_schema, JSON.stringify(h));
const home = await get('/');
const html = await home.text();
ok('home answers 200', home.status === 200, String(home.status));
ok('every response carries the schema marker', home.headers.get('x-almash-schema') === h.schema);
ok('nonce CSP and security headers are set', /nonce-/.test(home.headers.get('content-security-policy') ?? '') && home.headers.get('x-content-type-options') === 'nosniff' && !!home.headers.get('strict-transport-security'));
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
const q = await (await post('/api/quote', { model: 'iphone-13', storage: '128GB', condition: 'good', carrier_locked: false, quantity: 1 })).json();
ok('the estimator returns the price-table price', q.ask_us === false && q.unit_price_cents === table, JSON.stringify(q));
const askUs = await (await post('/api/quote', { model: 'other', storage: '128GB', condition: 'good' })).json();
ok('a model with no active price shows ask us', askUs.ask_us === true);
ok('a malformed quote request is refused', (await post('/api/quote', { model: 'x; drop', storage: '1', condition: 'good' })).status === 400);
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
ok('the seller page shows the request and the quote, and is noindex', mine.status === 200 && mineHtml.includes('iPhone 13') && /noindex/.test(mineHtml + (mine.headers.get('x-robots-tag') ?? '')));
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
const place = await get('/sell/iphone-13/toronto'); const ph = await place.text();
const confirmed = (await sql`select confirmed from app.carrier_days where province = 'ON'`)[0].confirmed;
ok('a place page answers 200 and follows the gate', place.status === 200 && (confirmed ? /rel="canonical"/.test(ph) : /noindex/.test(ph) && !/rel="canonical"/.test(ph)));
const syn = await get('/sell/13-pro-max/toronto');
ok('a synonym address answers a permanent redirect in one hop', [301, 308].includes(syn.status) && (syn.headers.get('location') ?? '').endsWith('/sell/iphone-13-pro-max/toronto'), `${syn.status} ${syn.headers.get('location')}`);
const nat = await get('/sell/iphone-13');
ok('the national sell address redirects to the worth page', [301, 308].includes(nat.status) && (nat.headers.get('location') ?? '').endsWith('/worth/iphone-13'));
for (const p of ['/sell/iphone-13/atlantis', '/worth/no-such-model', '/no-such-page', '/worth/iphone-13/128gb/mint']) ok(`${p} is a real 404`, (await get(p)).status === 404);
const one = await (await get('/worth/iphone-13/128gb/good')).text();
ok('a single storage and condition page is noindex', /noindex/.test(one));
const robots = await (await get('/robots.txt')).text();
ok('robots.txt closes the portals and the API and lists the sitemap', ['Disallow: /staff', 'Disallow: /admin', 'Disallow: /api/', 'Disallow: /internal/'].every((l) => robots.includes(l)) && /Sitemap: .*\/sitemap\.xml/.test(robots));
const sm = await (await get('/sitemap.xml')).text();
ok('the sitemap lists gated pages only', sm.includes('/worth/iphone-13<') && !sm.includes('/staff') && !sm.includes('/worth/other<') && (confirmed || !sm.includes('/sell/')));
ok('llms.txt is served', (await (await get('/llms.txt')).text()).startsWith('# BuyBack Program'));
ok('the share image works', (await get('/og?title=Test')).status === 200);
const titles = new Map();
for (const p of ['/', '/devices', '/business', '/business/toronto', '/blog', '/careers', '/privacy', '/terms', '/sign-in', '/worth/iphone-14', '/worth/ipad-mini-7']) {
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
  await sql`select app.staff_sign_in(${sql.json({ id, email: `${label}@example.test`, name: `Smoke ${label}`, role, sid: `smoke-${label}` })})`;
  const now = Math.floor(Date.now() / 1000);
  return { id, cookie: `${cookieName('buyback')}=${await seal(newSession({ sid: `smoke-${label}-${run}`, sub: id, role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), e.SESSION_SECRET)}` };
};
const admin = await session('admin', 'admin'), sales = await session('sales', 'sales'), intake = await session('intake', 'intake');
const leadId = (await sql`select id from app.lead where email = ${email}`)[0].id;
const ALL = ['/staff', '/staff/todos', '/staff/alerts', '/staff/activity'];
const SALES = ['/staff/leads', '/staff/leads?scope=pool', `/staff/leads/${leadId}`, '/staff/prices', '/staff/prices?type=ipad', '/staff/quotes', '/staff/visitors', `/staff/visitors?vid=${vid}`];
const ADMIN = ['/admin', '/admin/settings', '/admin/health', '/admin/seo'];
for (const p of [...ALL, ...SALES, ...ADMIN]) { const r = await get(p, { cookie: admin.cookie }); const t = await r.text(); ok(`Admin: ${p} answers 200`, r.status === 200 && t.includes('<h1'), String(r.status)); ok(`Admin: ${p} is noindex`, /noindex/.test((r.headers.get('x-robots-tag') ?? '') + t)); }
for (const p of [...ALL, ...SALES]) ok(`Sales: ${p} answers 200`, (await get(p, { cookie: sales.cookie })).status === 200);
for (const p of ADMIN) ok(`Sales: ${p} is closed`, [302, 307].includes((await get(p, { cookie: sales.cookie })).status));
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

await sql.end();
console.log(`\nsmoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
