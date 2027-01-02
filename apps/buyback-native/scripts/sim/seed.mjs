// Test sign-ins and one real address for every screen, written to a plan file for drive.mjs. Test database only:
//   DATABASE_URL=postgresql://... node seed.mjs plan.json files      (after scripts/test-db.sh with KEEP=1)
// `files` becomes the site's STORAGE_DIR: a drawn picture (or a one-page PDF) behind every file of the test database.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import postgres from 'postgres';
const url = process.env.DATABASE_URL ?? ''; if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('A local test database only.');
const sql = postgres(url, { max: 1, onnotice() {} }), sha = (s) => createHash('sha256').update(s).digest('hex'), one = async (q) => (await q)[0] ?? {};
const NAME = { admin: 'Morgan Admin', sales: 'Sam Sales', intake: 'Ira Intake', finance: 'Finley Finance' }, staff = {};
for (const [role, name] of Object.entries(NAME)) {
  const { id } = await one(sql`select md5(${'walk:' + role})::uuid id`), key = 'bbk_' + randomBytes(32).toString('hex');
  await sql`select app.staff_sign_in(${sql.json({ id, email: `walk-${role}@example.test`, name, role, sid: 'walk-' + role })})`;
  await sql`insert into app.api_key(staff_id,label,token_hash,tail,scope) values(${id},'walk phone',${sha(key)},${key.slice(-4)},'write')`; staff[role] = { id, key };
}
const person = async (table, email, name) => (await one(sql`select id from ${sql('app.' + table)} where email=${email}`)).id ?? (await one(sql`insert into ${sql('app.' + table)}(email,name) values(${email},${name}) returning id`)).id;
const raw = () => randomBytes(32).toString('base64url');
const seller = await person('seller', 'avery@example.test', 'Avery Example'), st = raw(); await sql`select app.seller_session_open(${seller},${sha(st)},'walk')`;
const inv = await person('investor', 'ivy@example.test', 'Ivy Example'), it = raw(); await sql`insert into app.investor_session(investor_id,token_sha256,expires_at) values(${inv},${sha(it)},now()+interval '5 days')`;
for (const s of ['offered', 'accepted', 'label_sent', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'returned']) if (!(await one(sql`select id from app.sale where seller_id=${seller} and status=${s}`)).id) await sql`update app.sale set seller_id=${seller} where id=(select id from app.sale where status=${s} order by (kind='online') desc, created_at desc limit 1)`;
// a photo is asked for only on a signed sale: the seller's sale on its way is always one (Jan 2: it was not, and the walk found no button)
const way = await one(sql`select s.id from app.sale s join app.agreement a on a.sale_id=s.id where s.status='label_sent' and s.kind='online' order by (s.seller_id=${seller}) desc nulls last, s.created_at limit 1`);
await sql`update app.sale set seller_id=${seller} where id=${way.id}`;
// the database tests leave sales with no device: such an offer cannot be signed, and its page looks empty
await sql`insert into app.sale_device(sale_id,n,model_name,storage,quoted_condition,unit_cents) select s.id,1,'iPhone 13','128GB','good',coalesce(s.offer_cents,20000) from app.sale s where s.kind='online' and not exists (select 1 from app.sale_device d where d.sale_id=s.id)`;
await sql`update app.sale set expires_at=now()+interval '5 days' where seller_id=${seller} and status='offered'`;
const sales = await sql`select distinct on (status) id,status,token from app.sale where seller_id=${seller} order by status, (id=${way.id}) desc, created_at desc`, all = await sql`select distinct on (status) id,status from app.sale order by status`, at = (s) => sales.find((x) => x.status === s);
// the film of the seller: the price it is given is the offer it signs, and the phone it photographs
for (const { id: one13 } of [at('offered'), at('label_sent')]) {
  await sql`update app.sale set title='iPhone 13, 128GB', offer_cents=30500, quantity=1 where id=${one13}`; await sql`update app.sale_device set model_name='iPhone 13', storage='128GB', quoted_condition='good', unit_cents=30500, model_id=(select id from app.device_model where slug='iphone-13') where sale_id=${one13} and n=1`; }
const self = await one(sql`select app.self_test_start(${at('label_sent').id}, '{"n":1}'::jsonb) r`).catch(() => ({}));
await sql`update app.resale_item set status='listed', listed_at=now(), sold_at=null, model_id=(select id from app.device_model where slug='iphone-13') where id=(select id from app.resale_item order by number limit 1)`;
await sql`update app.bug_report set reporter_id=${staff.sales.id} where id=(select id from app.bug_report order by number limit 1)`;
// a fresh lead nobody has: the database tests close or claim their own
const made = (await one(sql`select app.lead_capture(jsonb_build_object('kind','sell','name','Robin Example','email','robin-walk@example.test','phone','+15550100177','dedupe_key','walk-lead','device','{"route":"mail"}'::jsonb,'quote_id',app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good"}') ->> 'quote_id')) r`)).r;
await sql`update app.lead set owner_id=null, status='new' where token=${made.token}`;
const lead = await one(sql`select id,token from app.lead where token=${made.token} and status='new' and owner_id is null`), dev = await one(sql`select d.id,d.sale_id from app.sale_device d join app.sale s on s.id=d.sale_id where s.status='received' and d.model_name like 'iPhone%' order by (d.imei='490154203237518') desc nulls last, s.code limit 1`);
// the intake film opens this device's checklist at its first check, always the same one
await sql`delete from app.checklist_run where subject_kind='sale_device' and subject_id=${dev.id} and stage='staff'`;
await sql.begin(async (q) => { await q`select set_config('app.staff_id', ${staff.intake.id}, true)`; await q`select app.intake_test_start(${sql.json({ device_id: dev.id })})`; });
// a chat that waits for an answer: the first one in the table can be closed with an email beside it, and then the app rightly answers by email (Jan 2)
const talk = (await one(sql`select app.chat_send(${sql.json({ body: 'Are you open today?', visitor: 'walk-chat' })}) ->> 'token' t`)).t; await sql`select app.chat_handoff(${talk}, null)`;
const chat = (await one(sql`select id from app.chat where token=${talk} and status='waiting'`)).id;
const id = async (t) => (await one(sql`select id from ${sql('app.' + t)} limit 1`)).id, partner = await one(sql`select * from app.partner limit 1`), item = await one(sql`select number from app.resale_item where status='listed' limit 1`), ind = await one(sql`select slug from app.industry limit 1`);
const invoice = await one(sql`select id,token from app.invoice where status='sent' order by number desc limit 1`);
// a company for the outreach pages: the database tests remove their own
const firm = (await one(sql`select id from app.outreach_prospect where email='info@birch-walk.example'`)).id ?? (await one(sql`insert into app.outreach_prospect(kind,company,place,website,site_host,email,basis,found_url,found_on,fits) values('bulk','Birch Example Ltd','Toronto','https://birch-walk.example','birch-walk.example','info@birch-walk.example','published','https://birch-walk.example/contact',current_date,'They replace office laptops') returning id`)).id;
const m = 'iphone-13';
const S = {
  anon: ['/', '/devices', '/shop', `/shop/${item.number}`, '/buy', `/buy/${m}`, '/how-it-works', '/business', '/business/toronto', `/business/sell-iphone/${ind.slug}`, '/cancellation', '/careers', '/book-a-call', `/call/${lead.token}`, `/cash-for/${m}/in/canada-ontario-toronto`, '/compare', '/contact', '/events', '/faq', '/fr', '/fr/comment-ca-marche', '/fr/faq', `/fr/valeur/${m}`, '/guides', '/blog', '/notes', '/in', '/in/canada-ontario-toronto', `/offer/${m}/in/canada-ontario-toronto`, '/privacy', '/terms', '/about', '/search', `/sell/${m}`, `/sell/${m}/toronto`, '/sell-iphone', '/sell-iphone/toronto', `/trade-in/${m}/in/canada-ontario-toronto`, `/worth/${m}`, `/worth/${m}/128gb/good`, '/sign-in', '/account/sign-in', '/investor/sign-in', `/my-request/${lead.token}`, `/partner/${partner.token ?? partner.public_token ?? partner.link_token}`, self.r?.token && `/test/${self.r.token}`, '/no-such-page'],
  seller: ['/account', '/account/profile', '/account/rewards', '/account/updates', '/account/emails', ...sales.map((s) => `/account/sales/${s.id}`), `/sale/${at('offered').token}`, `/sale/${at('final_offer_sent').token}`, `/sale/${at('paid_out').token}/review`, `/sale/${at('accepted').token}/slip`],
  investor: ['/investor', '/investor/documents', '/investor/updates', '/investor/emails'],
  sales: ['/staff', '/staff/leads', `/staff/leads/${lead.id}`, '/staff/sales', ...all.map((s) => `/staff/sales/${s.id}`), '/staff/inbox', `/staff/inbox?c=chat:${chat}`, '/staff/inbox/write', '/staff/academy', '/staff/academy/portal-basics', '/staff/activity', '/staff/alerts', '/staff/bug-reports', `/staff/bug-reports/${(await one(sql`select id from app.bug_report where reporter_id=${staff.sales.id} limit 1`)).id}`, '/staff/business', '/staff/calls', '/staff/outreach', `/staff/outreach/${firm}`, '/staff/commissions', '/staff/connect', '/staff/dashboard', '/staff/data-checks', '/staff/guide', '/staff/live-map', '/staff/market-prices', '/staff/my-page', '/staff/prices', '/staff/quotes', '/staff/reviews', '/staff/scorecard', '/staff/search', '/staff/shop', '/staff/todos', '/staff/unanswered', '/staff/visitors'],
  intake: ['/staff', '/staff/intake', '/staff/sales', ...all.filter((s) => /received|inspected|returned/.test(s.status)).map((s) => `/staff/sales/${s.id}`), `/staff/sales/${dev.sale_id}/test/${dev.id}`, '/staff/shop', '/staff/todos', '/staff/alerts'],
  finance: ['/staff', '/staff/payouts', '/staff/payout-run', '/staff/partner-statements', '/staff/identity', '/staff/invoices', `/staff/invoices/${invoice.id}`, '/staff/money', '/staff/disputes', '/staff/documents', `/staff/disputes/${await id('dispute')}`, '/staff/accounting', '/staff/model', '/staff/risk', '/staff/sales', `/staff/sales/${all.find((s) => s.status === 'paid_out').id}`],
  admin: ['/admin', '/admin/academy', '/admin/api', '/admin/deck', '/admin/growth', '/admin/guides', '/admin/health', '/admin/investors', '/admin/kpis', '/admin/lens', '/admin/market-prices', '/admin/marketing', '/admin/reply-channels', '/admin/self-healing', `/admin/sellers/${seller}`, '/admin/seo', '/admin/settings', '/admin/staff-access', '/admin/staff-pages', '/admin/usage', `/staff/leads/${lead.id}`, '/staff/payouts']
};
const core = [/^\/$/, /^\/(devices|shop|search|faq|account|investor|admin|staff)$/, /^\/worth\/[^/]+$/, /^\/sell\/[^/]+$/, /^\/sale\/\w+$/, /^\/account\/(profile|sign-in|sales)/, /^\/staff\/(leads|sales|inbox|payouts|intake|disputes|todos|guide)/, /^\/admin\/(settings|kpis|health|staff-access)$/];
const stores = { anon: {}, seller: { 'buyback.seller': 'bbs_' + st }, investor: { 'buyback.investor': 'bbi_' + it }, ...Object.fromEntries(Object.entries(staff).map(([r, s]) => [r, { 'buyback.key': s.key }])) };
const plan = Object.fromEntries(Object.entries(S).map(([r, ps]) => [r, { store: stores[r], paths: ps.filter(Boolean), core: ps.filter((p) => p && core.some((c) => c.test(p))) }]));
const lost = Object.values(plan).flatMap((r) => r.paths).filter((x) => /undefined|null/.test(x)); if (lost.length) throw new Error(`The test data has nothing for: ${[...new Set(lost)].join(', ')}`);
plan.film = { photo: (at('label_sent') ?? at('accepted')).id, received: dev.sale_id }; // the sales its films work on
// ---- the files: a phone from the front, the back and the side, and an ID that is plainly a sample
const FILES = process.argv[3], svg = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).jpeg({ quality: 82 }).toBuffer();
const desk = '<defs><linearGradient id="d" x2="1" y2="1"><stop stop-color="#d9cbb6"/><stop offset="1" stop-color="#a8957a"/></linearGradient><linearGradient id="s" x2="1" y2="1"><stop stop-color="#4f7cc9"/><stop offset="1" stop-color="#1b2a52"/></linearGradient></defs><rect width="900" height="900" fill="url(#d)"/>';
const body = (fill, inner) => `${desk}<g transform="rotate(-6 450 450)"><rect x="268" y="118" width="380" height="690" rx="62" fill="#000" opacity=".22"/><rect x="255" y="100" width="380" height="690" rx="62" fill="#23262d"/><rect x="267" y="112" width="356" height="666" rx="50" fill="${fill}"/>${inner}</g>`;
if (FILES) {
  const phones = await Promise.all([body('url(#s)', '<rect x="395" y="130" width="100" height="26" rx="13" fill="#000"/>'), body('#39465e', '<rect x="285" y="130" width="160" height="160" rx="40" fill="#2c374b"/><circle cx="330" cy="175" r="30" fill="#0b0e14"/><circle cx="400" cy="245" r="30" fill="#0b0e14"/>'),
    `${desk}<g transform="rotate(8 450 450)"><rect x="110" y="410" width="680" height="62" rx="28" fill="#55617a"/><rect x="250" y="404" width="90" height="10" rx="5" fill="#333c4d"/></g>`].map((b) => svg(900, 900, b)));
  const card = await svg(1000, 630, '<rect width="1000" height="630" rx="36" fill="#dfe8f1"/><rect width="1000" height="110" rx="36" fill="#2f5d8a"/><text x="40" y="74" font-family="sans-serif" font-size="46" fill="#fff">SAMPLE CARD, NOT AN ID</text><rect x="50" y="160" width="250" height="320" rx="14" fill="#b4c3d3"/><circle cx="175" cy="270" r="62" fill="#8296ab"/><rect x="85" y="350" width="180" height="130" rx="60" fill="#8296ab"/><text x="350" y="230" font-family="sans-serif" font-size="44" fill="#22303f">Avery Example</text><text x="350" y="300" font-family="sans-serif" font-size="34" fill="#22303f">Made for a test</text>');
  const page = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 288 432]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj\n4 0 obj<</Length 52>>stream\nBT /F 22 Tf 40 380 Td (Sample label for a test) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>');
  const keep = (key, type, bytes) => { const f = path.join(FILES, key); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); fs.writeFileSync(`${f}.type`, type); };
  await sql`update app.document set content_type='image/jpeg' where kind like 'id\\_%' or kind like '%photo'`; await sql`update app.document set content_type='application/pdf' where kind in ('label','return_label')`;
  await sql`insert into app.resale_photo(item_id,key,content_type,bytes,sort) select i.id,'resale/2026/12/'||gen_random_uuid()||'.jpg','image/jpeg',1000,n from app.resale_item i cross join generate_series(1,3) n where not exists (select 1 from app.resale_photo p where p.item_id=i.id)`;
  (await sql`select storage_key k, kind from app.document where purged_at is null order by created_at, id`).forEach((d, i) => keep(d.k, /label/.test(d.kind) ? 'application/pdf' : 'image/jpeg', /label/.test(d.kind) ? page : /^id_/.test(d.kind) ? card : phones[i % 3]));
  (await sql`select key k, sort from app.resale_photo order by item_id, sort`).forEach((p, i) => keep(p.k, 'image/jpeg', phones[i % 3]));
}
fs.writeFileSync(process.argv[2] ?? 'plan.json', JSON.stringify(plan)); console.log(Object.entries(plan).filter(([, p]) => p.paths).map(([r, p]) => `${r} ${p.paths.length} (${p.core.length})`).join(', ')); await sql.end();
