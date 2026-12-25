import { refusalMessage } from '@almash/kit/db';
import { env } from '@/lib/env';
import { apiWho } from '@/server/api-access';
import { door, rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';
import { catalogue, siteFacts } from '@/server/site';
import { cleanValue } from '@/features/device-test/shot';
import { HANDLERS } from '@/features/mobile/modules';
import { isRefusal, once, ownerOf } from '@/server/uploads';
import { alertSeen } from '@/server/alert-seen';
import { verifyElevation } from '@/features/mobile/modules/elevate';
import { sellerFromRequest } from '@/features/mobile/modules/seller-auth';
import { MobileError, matchPattern, type Ctx } from '@/features/mobile/registry';
import { MOBILE_API_VERSION, MOBILE_MIN_BUILD, READ_ONLY_KEY, TEST_TOKEN, UUID, answerJson, bearerKey, keyRefusal, matchRoute, readAnswer, readCode, readPush, readQuote, type MobileAnswer } from '@/features/mobile/contract';

// The native app's API (contract: src/features/mobile/contract.ts). No cookie is read here. A seller needs no account: the
// quote is public and a self-test is opened by its own link token. Staff send a phone key (each person makes
// their own on My account); it acts as that one staff member and the database checks their role on every call, exactly as on the site.
export const dynamic = 'force-dynamic';

const done = <T,>(data: T, status = 200) => new Response(answerJson({ ok: true, data } satisfies MobileAnswer<T>), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const fail = (error: string, code: Extract<MobileAnswer<never>, { ok: false }>['code'], status: number) =>
  Response.json({ ok: false, error, code } satisfies MobileAnswer<never>, { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
// a save that waited for its photos (it carries a key) is tried again after an outage, and shown to the person only when it was refused
const refuse = (e: unknown, req: Request) => (req.headers.has('idempotency-key') && !isRefusal(e) ? fail(refusalMessage(e), 'rate', 503) : fail(refusalMessage(e), 'refused', 422));

// Routes the slices add (modules/*): content pages, seller, staff and Admin screens. Same rules as the routes below.
async function handleModule(req: Request, path: string[]): Promise<Response> {
  const joined = path.join('/');
  let hit: { h: (typeof HANDLERS)[number]; params: Record<string, string> } | null = null;
  for (const h of HANDLERS) { if (h.method !== req.method) continue; const params = matchPattern(h.pattern, joined); if (params) { hit = { h, params }; break; } }
  if (!hit) return fail('Not found.', 'not_found', 404);
  const { h, params } = hit;
  const build = Number(req.headers.get('x-buyback-build') ?? '0');
  if (Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return fail('Update BuyBack to keep going.', 'update_app', 426);
  let staff: Ctx['staff'] = null, seller: Ctx['seller'] = null, elevated = false;
  if (h.auth === 'staff') {
    const k = bearerKey(req.headers.get('authorization'));
    const a = k ? await apiWho(`Bearer ${k}`, true) : null;
    if (!a || !a.ok) return fail(...keyRefusal(a));
    if (h.write && a.who.scope !== 'write') return fail(READ_ONLY_KEY, 'refused', 403);
    staff = { staff_id: a.who.staff_id, key_id: a.who.key_id, scope: a.who.scope };
    elevated = verifyElevation(req.headers.get('x-buyback-elevate'), staff.key_id, staff.staff_id);
    if (h.elevate && !elevated) return fail('Confirm with Face ID first.', 'auth', 403);
  } else if (h.auth === 'seller') {
    seller = await sellerFromRequest(req);
    if (!seller) return fail('Sign in to see this.', 'auth', 401);
  }
  const who = await clientKey();
  if (!(await allowed(`m:${h.method}${h.pattern}:${staff?.key_id ?? seller?.id ?? who.key ?? 'unknown'}`, null, h.perMinute, '1 minute'))) return fail('Too many tries. Wait a minute and try again.', 'rate', 429);
  let body: unknown = {};
  if (req.method === 'POST') { if (Number(req.headers.get('content-length') ?? 0) > (h.auth === 'staff' ? 200000 : 20000)) return fail('That is too long.', 'bad_request', 413); try { body = await req.json(); } catch { body = {}; } }
  const ctx: Ctx = { params, query: new URL(req.url).searchParams, body, staff, seller, headers: req.headers, elevated,
    asStaff: (call, name, p = {}) => door({ id: staff!.staff_id, aal: 'aal2' }, call, name, p) as never };
  // the page a staff member opened in the app reads the alerts that point at it, as on the website
  if (staff && req.method === 'GET') await alertSeen(staff.staff_id, [], `/${joined}${ctx.query.size ? `?${ctx.query}` : ''}`);
  try { return done(await h.run(ctx)); } catch (e) { return e instanceof MobileError ? fail(e.message, e.code, e.status) : refuse(e, req); }
}

async function handle(req: Request, path: string[]): Promise<Response> {
  const m = matchRoute(req.method, path.join('/'));
  if (!m) return handleModule(req, path);
  const { route, id } = m;
  const build = Number(req.headers.get('x-buyback-build') ?? '0');
  if (route.path !== '/meta' && Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return fail('Update BuyBack to keep going.', 'update_app', 426);
  let staff: { staff_id: string; key_id: string; scope: 'read' | 'write' } | null = null;
  if (route.auth === 'staff') {
    const k = bearerKey(req.headers.get('authorization'));
    const a = k ? await apiWho(`Bearer ${k}`, true) : null;
    if (!a || !a.ok) return fail(...keyRefusal(a));
    if (route.write && a.who.scope !== 'write') return fail(READ_ONLY_KEY, 'refused', 403);
    staff = { staff_id: a.who.staff_id, key_id: a.who.key_id, scope: a.who.scope };
  }
  const who = await clientKey();
  const bucket = `m:${route.method}${route.path}:${staff?.key_id ?? who.key ?? 'unknown'}`;
  if (!(await allowed(bucket, null, route.perMinute, '1 minute'))) return fail('Too many tries. Wait a minute and try again.', 'rate', 429);
  let body: unknown = {};
  if (req.method === 'POST') { if (Number(req.headers.get('content-length') ?? 0) > 8000) return fail('That is too long.', 'bad_request', 413); try { body = await req.json(); } catch { body = {}; } }
  const asStaff = <T = Record<string, unknown>>(call: 'staff_read' | 'staff_do', name: string, p: Record<string, unknown> = {}) => door<T>({ id: staff!.staff_id, aal: 'aal2' }, call, name, p);

  try {
    switch (`${route.method} ${route.path}`) {
      case 'GET /meta': {
        const f = await siteFacts();
        return done({ version: MOBILE_API_VERSION, min_build: MOBILE_MIN_BUILD, site: env.appUrl, name: f.site_name, phone: f.site_phone, email: f.site_email, payout_time: f.payout_time_text, payout_methods: f.payout_methods_text,
          quote_valid_days: f.quote_valid_days, help: `${env.appUrl}/contact`, privacy: `${env.appUrl}/privacy`, terms: `${env.appUrl}/terms`, sell: `${env.appUrl}/sell`, account: `${env.appUrl}/account/sign-in` });
      }
      case 'GET /catalogue': return done(await catalogue());
      case 'POST /quote': {
        const q = readQuote(body); if (!q.ok) return fail(q.message, 'bad_request', 400);
        return done(await rpc('quote_make', { p: { ...q.v, visitor: null } }));
      }
      case 'GET /self-test/:id': {
        if (!id || !TEST_TOKEN.test(id)) return fail('That test link is not valid.', 'not_found', 404);
        const t = await rpc<Record<string, unknown> | null>('self_test_get', { p_token: id });
        return t ? done(t) : fail('This test link is closed or has expired. Start a new test from your sale page.', 'not_found', 404);
      }
      case 'POST /self-test/:id/answer': {
        if (!id || !TEST_TOKEN.test(id)) return fail('That test link is not valid.', 'not_found', 404);
        const a = readAnswer(body); if (!a.ok) return fail(a.message, 'bad_request', 400);
        return done(await rpc('self_test_save', { p_token: id, p: { item: a.v.item, outcome: a.v.outcome, choice: a.v.choice, value: a.v.number ? { number: a.v.number, typed: true } : cleanValue(a.v.value), skip_reason: a.v.skip_reason, client: { ua: 'BuyBack app' } } }));
      }
      case 'POST /self-test/:id/finish': {
        if (!id || !TEST_TOKEN.test(id)) return fail('That test link is not valid.', 'not_found', 404);
        return done(await rpc('self_test_finish', { p_token: id }));
      }
      case 'GET /staff/intake': {
        // the board shows what is coming and what is on the bench; prices and the seller's name stay on the site
        const q = await asStaff<Record<string, Array<Record<string, unknown>>>>('staff_read', 'intake_queue');
        const row = (r: Record<string, unknown>) => ({ id: r.id, code: r.code, status: r.status, title: r.title, quantity: r.quantity, received_at: r.received_at, next: r.next, ready: r.ready ?? null });
        return done({ coming: (q.coming ?? []).map(row), bench: (q.bench ?? []).map(row), checks: (q.checks ?? []).map(row), returns: (q.returns ?? []).map(row) });
      }
      case 'POST /staff/intake/receive': {
        const code = readCode(body); if (!code) return fail('Scan or type the sale code, like BB-7K3M9Q.', 'bad_request', 400);
        return done(await asStaff('staff_do', 'intake_receive', { code }));
      }
      case 'GET /staff/sales/:id': {
        if (!id) return fail('That sale was not found.', 'not_found', 404);
        const s = await asStaff<{ id: string; code: string; status: string; title: string | null; quantity: number; devices: Array<Record<string, unknown>> } | null>('staff_read', 'sale_get', UUID.test(id) ? { id } : { code: id });
        // the seller's name, contact details and payout details never leave through the app
        return s ? done({ id: s.id, code: s.code, status: s.status, title: s.title, quantity: s.quantity, devices: (s.devices ?? []).map((d) => ({ id: d.id, n: d.n, model_name: d.model_name, storage: d.storage, quoted_condition: d.quoted_condition, imei: d.imei, serial: d.serial })) }) : fail('That sale was not found.', 'not_found', 404);
      }
      case 'GET /staff/devices/:id/test': { if (!id || !UUID.test(id)) return fail('That device was not found.', 'not_found', 404); const t = await asStaff('staff_read', 'intake_test_get', { device_id: id }); return t ? done(t) : fail('That device was not found.', 'not_found', 404); }
      case 'POST /staff/devices/:id/test/start': { if (!id || !UUID.test(id)) return fail('That device was not found.', 'not_found', 404); return done(await asStaff('staff_do', 'intake_test_start', { device_id: id })); }
      case 'POST /staff/devices/:id/test/save': {
        if (!id || !UUID.test(id)) return fail('That device was not found.', 'not_found', 404);
        const a = readAnswer(body); if (!a.ok) return fail(a.message, 'bad_request', 400);
        const value = a.v.text ? { text: a.v.text } : a.v.number ? { number: a.v.number } : cleanValue(a.v.value);
        return done(await asStaff('staff_do', 'intake_test_save', { device_id: id, item: a.v.item, outcome: a.v.outcome, choice: a.v.choice, value, skip_reason: a.v.skip_reason, scale_shown: a.v.scale_shown, retested: a.v.retested, ...(a.v.doc_ids ? { doc_ids: a.v.doc_ids } : {}) }));
      }
      case 'POST /staff/devices/:id/test/finish': { if (!id || !UUID.test(id)) return fail('That device was not found.', 'not_found', 404);
        // one that waited for its photos carries a key: tried again after a lost answer it is not refused as already finished
        const key = req.headers.get('idempotency-key'), finish = () => asStaff('staff_do', 'intake_test_finish', { device_id: id });
        return done(key ? await once(key, ownerOf.staff(staff!.staff_id), 'step', async () => { await finish(); return { ok: true }; }) : await finish());
      }
      // phone alerts for the staff member the key belongs to (the same tables and topics as the site's alert settings)
      case 'POST /staff/push': {
        const r = readPush(body); if (!r.ok) return fail(r.message, 'bad_request', 400);
        return done(await rpc('push_register', { p: { staff_id: staff!.staff_id, key_id: staff!.key_id, token: r.v.token, platform: r.v.platform, device: r.v.device } }));
      }
      case 'POST /staff/push/remove': {
        const t = typeof (body as { token?: unknown })?.token === 'string' ? (body as { token: string }).token.slice(0, 4096) : null;
        return done(await rpc('push_unregister', { p: { staff_id: staff!.staff_id, token: t, id: null } }));
      }
      case 'POST /staff/push/test': return done(await rpc('push_test', { p: { staff_id: staff!.staff_id } }));
    }
    return fail('Not found.', 'not_found', 404);
  } catch (e) { return refuse(e, req); }
}

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, (await ctx.params).path); }
export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, (await ctx.params).path); }
