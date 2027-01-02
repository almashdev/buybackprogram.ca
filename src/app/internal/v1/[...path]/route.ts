import { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, createInternalHandler, parseApprovalAction, parseDoorCall, decodeCursor, healthPayload, LEAD_STATUSES_V1, once, page, REQUIRED_ACTIONS, type Route, textStopsRoute, type RouteContext } from '@/server/internal-kit';
import { isoDay } from '@almash/kit/time';
import { SLUG, env } from '@/lib/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { rpc } from '@/server/db';
import { hubKeys } from '@/server/hub';
import { liveMap } from '@/server/live-map';

export const dynamic = 'force-dynamic';

// The internal API v1 the Almash hub reads (spec section 7). The kit checks the signature, the actor and the rate
// limit; the routes below are BuyBack's read models. The work item kind is "sale"; money is payouts out to sellers.
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type Cur = { at: string; id: string };
const list = (what: string, extra: (c: RouteContext) => Record<string, unknown> = () => ({})): Route => ({
  async handle(c) {
    const cur = decodeCursor<Cur>(c.cursor);
    const rows = await rpc<Array<Record<string, unknown>>>('internal_list', { p_what: what, p_limit: c.limit, p_after_at: cur?.at ?? null, p_after_id: cur?.id ?? null, p: extra(c) });
    const keyOf = (r: Record<string, unknown>): Cur => ({ at: r.staff_id !== undefined ? '1970-01-01T00:00:00.000Z' : String(r.opened_at ?? r.raised_at ?? r.at ?? r.created_at ?? r.updated_at ?? r.last_active_at ?? ''), id: String(r.id ?? r.staff_id) });
    const p = page(rows, c.limit, keyOf);
    return { data: p.rows, next_cursor: p.next };
  }
});
const day = (v: string | null, fallback: Date): string => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : isoDay(fallback));
const range = (c: RouteContext) => ({ p_from: day(c.url.searchParams.get('from'), new Date(Date.now() - 30 * 86400_000)), p_to: day(c.url.searchParams.get('to'), new Date()) });
const ORDER_STATUSES = ['requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed', 'declined', 'expired', 'return_due', 'returned', 'cancelled'];
const idem = { get: async (k: string) => (await rpc<unknown>('idem_get', { p_key: k })) ?? undefined, put: async (k: string, a: unknown, ttl: number) => { await rpc('idem_put', { p_key: k, p_answer: a as Record<string, unknown>, p_ttl: ttl }); } };

const routes: Record<string, Route> = {
  'GET /health': { async handle() { const db = await rpc<{ db_schema: number }>('health_public'); return { data: healthPayload({ slug: SLUG, version: process.env.APP_VERSION ?? 'dev', schema: SCHEMA_MARKER, dbSchema: String(db.db_schema).padStart(4, '0') }) }; } },
  'GET /meta': { async handle() { return { data: { biz: SLUG, name: 'BuyBack Program', roles: ['admin', 'sales', 'intake', 'finance'], order_kinds: ['sale'], lead_statuses: LEAD_STATUSES_V1, order_statuses: ORDER_STATUSES, actions: [...REQUIRED_ACTIONS, ...APPROVAL_ACTIONS], metrics: ['leads_open', 'leads_unassigned', 'todos_open', 'alerts_open', 'orders_open', 'payouts_due', 'devices_to_inspect', 'quotes_today'] } }; } },
  'GET /changes': { async handle() {
    const [todos, alerts, activity, counts] = await Promise.all([
      rpc('internal_list', { p_what: 'todos', p_limit: 50, p_after_at: null, p_after_id: null, p: { status: 'open' } }), rpc('internal_list', { p_what: 'alerts', p_limit: 50, p_after_at: null, p_after_id: null, p: { open: '1' } }),
      rpc('internal_list', { p_what: 'activity', p_limit: 50, p_after_at: null, p_after_id: null, p: {} }), rpc('internal_counts')]);
    return { data: { todos, alerts, activity, counts, approvals: await rpc('internal_approvals') } };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this business's own door for the names it lists
  'GET /approvals': { actor: true, async handle() { return { data: await rpc('internal_approvals') }; } },
  'GET /door/catalog': { actor: true, async handle() { return { data: await rpc('hub_catalog') }; } },
  'POST /door': { actor: true, async handle(c) {
    const d = parseDoorCall(c.body);
    const run = async () => { try { return await rpc('hub_door', { p_staff: c.actor!.staff_id, p_call: d.call, p_name: d.name, p: d.params, p_request: c.requestId }); } catch (e) { throw bridgeFailure((e as { code?: string }).code, e instanceof Error ? e.message : 'Refused.'); } };
    return { data: d.call.endsWith('_do') ? await once(idem, c.idempotencyKey, run) : await run() };
  } },
  // the hub's map of every business: places, pages and levels only (kit live-map), for an administrator there
  'GET /live-map': { actor: true, roles: ['admin'], async handle() { return { data: await liveMap.read(null) }; } },
  'GET /todos': list('todos', (c) => ({ status: c.url.searchParams.get('status') })),
  'GET /alerts': list('alerts', (c) => ({ open: c.url.searchParams.get('open') })),
  'GET /activity': list('activity'),
  // r44 port (0021): a Sales actor reads the leads they hold and the open pool, never another person's
  'GET /leads': list('leads', (c) => (c.actor?.role === 'sales' ? { only_owner: c.actor.staff_id } : {})),
  'GET /orders': { async handle(c) {
    const cur = decodeCursor<Cur>(c.cursor);
    const st = c.url.searchParams.get('status');
    const rows = await rpc<Array<Record<string, unknown>>>('internal_orders', { p_limit: c.limit, p_after_at: cur?.at ?? null, p_after_id: cur?.id ?? null, p: { status: st && ORDER_STATUSES.includes(st) ? st : null } });
    const p = page(rows, c.limit, (r): Cur => ({ at: String(r.placed_at), id: String(r.id) }));
    return { data: p.rows, next_cursor: p.next };
  } },
  'GET /staff': list('staff'),
  'GET /money/summary': { actor: true, roles: ['admin', 'finance'], async handle(c) { return { data: await rpc('internal_money', { ...range(c), p_by_day: false }) }; } },
  'GET /money/days': { async handle(c) { return { data: await rpc('internal_money', { ...range(c), p_by_day: true }) }; } },
  'GET /customers/changes': list('customers'),
  // the shared phone line: "is this number one of yours?" (inventory 10b), E.164 only. By id or email: one customer, for
  // the hub's People page.
  'GET /customers/lookup': { async handle(c) {
    const id = c.url.searchParams.get('id'), email = c.url.searchParams.get('email');
    if (id || email) {
      if (id && !UUID.test(id)) throw new ApiFailure(404, 'not_found', 'No customer here has that.');
      const row = await rpc<Record<string, unknown> | null>('customer_get', { p: id ? { id } : { email } });
      if (!row) throw new ApiFailure(404, 'not_found', 'No customer here has that.');
      return { data: row };
    }
    const phone = c.url.searchParams.get('phone') ?? '';
    if (!/^\+[0-9]{8,15}$/.test(phone)) throw new ApiFailure(400, 'bad_request', 'phone must be E.164.');
    return { data: await rpc('customer_lookup', { p_phone: phone }) };
  } },
  // the whole list of numbers on STOP from the shared line: their marketing email stops too (0143, almash REQ-132)
  'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers })),
  'POST /comms/missed-call': { async handle(c) {
    const phone = String((c.body as { phone?: unknown } | null)?.phone ?? '');
    if (!/^\+[0-9]{8,15}$/.test(phone)) throw new ApiFailure(400, 'bad_request', 'phone must be E.164.');
    return { data: await rpc('missed_call', { p_phone: phone }) };
  } },
  // the hub's word on a person: role, name, and active or ended
  'POST /staff/sync': { async handle(c) {
    const b = (c.body ?? {}) as Record<string, unknown>;
    if (!UUID.test(String(b.staff_id)) || (b.status !== 'active' && b.status !== 'ended')) throw new ApiFailure(400, 'bad_request', 'staff_id and status are required.');
    return { data: { known: await rpc<boolean>('staff_sync', { p: { staff_id: b.staff_id, status: b.status, role: b.role, name: b.name, email: b.email, mv: Number.isInteger(b.mv) ? b.mv : null } }) } };
  } },
  'POST /staff/revoke': { async handle(c) {
    const b = (c.body ?? {}) as { sid?: unknown; staff_id?: unknown; reason?: unknown; before?: unknown };
    const one = typeof b.sid === 'string' && b.sid !== '', all = typeof b.staff_id === 'string' && UUID.test(b.staff_id);
    if (!one && !all) throw new ApiFailure(400, 'bad_request', 'sid or staff_id is required.');
    if (one) await rpc('session_revoke', { p_sid: String(b.sid).slice(0, 80), p_reason: typeof b.reason === 'string' ? b.reason : 'hub' });
    if (all) await rpc('staff_sessions_end', { p_staff: b.staff_id, p_before: typeof b.before === 'string' && Number.isFinite(Date.parse(b.before)) ? b.before : null });   // every session of the person, website and app; before: a new authenticator, only those from before that moment
    return { data: { ok: true } };
  } },
  // the actor is checked first (401, by the kit handler: an action always runs as a named person), then the
  // idempotency key (400), as the kit 0.1.1 contract test expects
  'POST /actions': { actor: true, async handle(c) {
    const b = (c.body ?? {}) as { action?: unknown; target?: unknown; params?: unknown };
    if (!c.actor) throw new ApiFailure(401, 'actor_required', 'This call needs an actor.');
    if (!c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const ap = parseApprovalAction(b);
    const answer = await once(idem, c.idempotencyKey, async () => {
      if (ap) {
        try { return await rpc('internal_approval_decide', { p_staff: c.actor!.staff_id, p_id: ap.id, p_approve: ap.approve, p_reason: ap.reason, p_request: c.requestId }); }
        catch (e) { throw bridgeFailure((e as { code?: string }).code, e instanceof Error ? e.message : 'Refused.'); }
      }
      if (typeof b.action !== 'string' || !(REQUIRED_ACTIONS as readonly string[]).includes(b.action)) throw new ApiFailure(400, 'unknown_action', 'That action is not available.');
      try { return await rpc('internal_action', { p_staff: c.actor!.staff_id, p_action: b.action, p_target: (b.target ?? {}) as Record<string, unknown>, p_params: (b.params ?? {}) as Record<string, unknown> }); }
      catch (e) { throw new ApiFailure(422, 'refused', e instanceof Error ? e.message : 'Refused.'); }
    });
    return { data: answer };
  } }
};

const g = globalThis as unknown as { __bbInternal?: (req: Request) => Promise<Response> };
const handler = (req: Request) => (g.__bbInternal ??= createInternalHandler({ slug: SLUG, schemaMarker: SCHEMA_MARKER, keys: env.internalKeys, hubKeys: hubKeys(), routes }))(req);
export const GET = handler;
export const POST = handler;
