// Test sign-ins and one real address for every screen, written to a plan file for drive.mjs. Test database only:
//   DATABASE_URL=postgresql://... node seed.mjs plan.json      (after scripts/test-db.sh with KEEP=1)
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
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
const sales = await sql`select distinct on (status) id,status,token from app.sale where seller_id=${seller} order by status`, all = await sql`select distinct on (status) id,status from app.sale order by status`, at = (s) => sales.find((x) => x.status === s);
const self = await one(sql`select app.self_test_start(${at('label_sent').id}, '{"n":1}'::jsonb) r`).catch(() => ({}));
await sql`update app.resale_item set status='listed', listed_at=now(), sold_at=null, model_id=(select id from app.device_model where slug='iphone-13') where id=(select id from app.resale_item order by number limit 1)`;
await sql`update app.bug_report set reporter_id=${staff.sales.id} where id=(select id from app.bug_report order by number limit 1)`;
const lead = await one(sql`select id,token from app.lead where kind='sell' and status='new' and owner_id is null limit 1`), dev = await one(sql`select d.id,d.sale_id from app.sale_device d join app.sale s on s.id=d.sale_id where s.status='received' limit 1`);
const id = async (t) => (await one(sql`select id from ${sql('app.' + t)} limit 1`)).id, partner = await one(sql`select * from app.partner limit 1`), item = await one(sql`select number from app.resale_item where status='listed' limit 1`), ind = await one(sql`select slug from app.industry limit 1`);
const m = 'iphone-13';
const S = {
  anon: ['/', '/devices', '/shop', `/shop/${item.number}`, '/buy', `/buy/${m}`, '/how-it-works', '/business', '/business/toronto', `/business/sell-iphone/${ind.slug}`, '/cancellation', '/careers', `/cash-for/${m}/in/canada-ontario-toronto`, '/compare', '/contact', '/events', '/faq', '/fr', '/fr/comment-ca-marche', '/fr/faq', `/fr/valeur/${m}`, '/guides', '/blog', '/notes', '/in', '/in/canada-ontario-toronto', `/offer/${m}/in/canada-ontario-toronto`, '/privacy', '/terms', '/about', '/search', `/sell/${m}`, `/sell/${m}/toronto`, '/sell-iphone', '/sell-iphone/toronto', `/trade-in/${m}/in/canada-ontario-toronto`, `/worth/${m}`, `/worth/${m}/128gb/good`, '/sign-in', '/account/sign-in', '/investor/sign-in', `/my-request/${lead.token}`, `/partner/${partner.token ?? partner.public_token ?? partner.link_token}`, self.r?.token && `/test/${self.r.token}`, '/no-such-page'],
  seller: ['/account', '/account/profile', '/account/rewards', '/account/updates', ...sales.map((s) => `/account/sales/${s.id}`), `/sale/${at('offered').token}`, `/sale/${at('final_offer_sent').token}`, `/sale/${at('paid_out').token}/review`, `/sale/${at('accepted').token}/slip`],
  investor: ['/investor', '/investor/documents', '/investor/updates'],
  sales: ['/staff', '/staff/leads', `/staff/leads/${lead.id}`, '/staff/sales', ...all.map((s) => `/staff/sales/${s.id}`), '/staff/chats', `/staff/chats/${await id('chat')}`, '/staff/academy', '/staff/academy/portal-basics', '/staff/activity', '/staff/alerts', '/staff/bug-reports', `/staff/bug-reports/${(await one(sql`select id from app.bug_report where reporter_id=${staff.sales.id} limit 1`)).id}`, '/staff/business', '/staff/commissions', '/staff/connect', '/staff/dashboard', '/staff/data-checks', '/staff/guide', '/staff/live-map', '/staff/market-prices', '/staff/my-page', '/staff/prices', '/staff/quotes', '/staff/reviews', '/staff/scorecard', '/staff/search', '/staff/shop', '/staff/todos', '/staff/unanswered', '/staff/visitors'],
  intake: ['/staff', '/staff/intake', '/staff/sales', ...all.filter((s) => /received|inspected|returned/.test(s.status)).map((s) => `/staff/sales/${s.id}`), `/staff/sales/${dev.sale_id}/test/${dev.id}`, '/staff/shop', '/staff/todos', '/staff/alerts'],
  finance: ['/staff', '/staff/payouts', '/staff/identity', '/staff/money', '/staff/disputes', `/staff/disputes/${await id('dispute')}`, '/staff/accounting', '/staff/model', '/staff/risk', '/staff/sales', `/staff/sales/${all.find((s) => s.status === 'paid_out').id}`],
  admin: ['/admin', '/admin/academy', '/admin/api', '/admin/deck', '/admin/growth', '/admin/guides', '/admin/health', '/admin/investors', '/admin/kpis', '/admin/lens', '/admin/market-prices', '/admin/marketing', '/admin/reply-channels', '/admin/self-healing', `/admin/sellers/${seller}`, '/admin/seo', '/admin/settings', '/admin/staff-access', '/admin/staff-pages', '/admin/usage', `/staff/leads/${lead.id}`, '/staff/payouts']
};
const core = [/^\/$/, /^\/(devices|shop|search|faq|account|investor|admin|staff)$/, /^\/worth\/[^/]+$/, /^\/sell\/[^/]+$/, /^\/sale\/\w+$/, /^\/account\/(profile|sign-in|sales)/, /^\/staff\/(leads|sales|chats|payouts|intake|disputes|todos|guide)/, /^\/admin\/(settings|kpis|health|staff-access)$/];
const stores = { anon: {}, seller: { 'buyback.seller': 'bbs_' + st }, investor: { 'buyback.investor': 'bbi_' + it }, ...Object.fromEntries(Object.entries(staff).map(([r, s]) => [r, { 'buyback.key': s.key }])) };
const plan = Object.fromEntries(Object.entries(S).map(([r, ps]) => [r, { store: stores[r], paths: ps.filter(Boolean), core: ps.filter((p) => p && core.some((c) => c.test(p))) }]));
fs.writeFileSync(process.argv[2] ?? 'plan.json', JSON.stringify(plan)); console.log(Object.entries(plan).map(([r, p]) => `${r} ${p.paths.length} (${p.core.length})`).join(', ')); await sql.end();
