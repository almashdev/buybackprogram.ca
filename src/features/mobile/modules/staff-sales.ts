import { staffInbox } from '@/server/inbox';
import { sentWords, waitsParams, type WaitsSent } from '@/features/portal/waits';
import { mayOffer, mayReopen, maySignAgain, ownSales, type LeadSale } from '@/lib/lead-sales';
import { foundWords } from '@/lib/found-words';
import { contactOpen, noEmail, noText } from '@/lib/seller-reach';
import 'server-only';
import type { QuoteList } from '@/lib/quote-list';
import { MobileError, type Ctx, type Handler } from '../registry';
import { UUID } from '../contract';
import { CALL_TAPS } from '@almash/kit/leads';
import { pickRelease } from '@almash/kit/whatsnew';
import { STAFF_NOTES } from '@/features/whats-new/notes';
import { learn } from '@/features/learn/server';
import { store } from '@/server/files';
import { env } from '@/lib/env';
import { WHY } from '@/features/inbound/sort';
import { rpc } from '@/server/db';
import { once, ownerOf } from '@/server/uploads';
import { askLiveMap, liveMap } from '@/server/live-map';
import { catalogue, type Catalogue } from '@/server/site';
import { pagesLike } from '@/features/portal/menu';
import { filesHandlers } from './files-pdf';
import { staffOpsAdminHandlers } from './staff-ops-admin-routes';
import { shortWhen } from '@/lib/dates';
import { fieldTime, fixLine, INTRO as STEP_INTRO, lastStep, open as openSteps, shut, TITLE as STEP_TITLE, type Step, type StepFix } from '../../sale-steps/words.ts';
import { BUG_STATUSES, BUSINESS_VIEWS, DAYS, LEAD_SCOPES, SALE_VIEWS, byCity, calendarVM, def, htmlBlocks, offerListFields, parsePriceCsv, pickOf, portalRoles, readAct, withOptions, type ActionDef } from './staff-sales-shape';

// REQ-094: the Sales desk and the pages every staff member shares (home, leads, chats, to-dos, sales, scorecard, academy, guide).
// Each handler reads with the same staff_read name the website page uses and the database checks the role. A write goes through
// POST /staff/desk/act, which accepts only the actions in staff-sales-shape.ts (the website's own forms).
type Row = Record<string, unknown>;
const staff = (perMinute = 60): Pick<Handler, 'method' | 'auth' | 'perMinute'> => ({ method: 'GET', auth: 'staff', perMinute });
const get = (pattern: string, run: Handler['run'], perMinute = 60): Handler => ({ ...staff(perMinute), pattern, run });
const read = <T = Row>(c: Ctx, name: string, p: Record<string, unknown> = {}) => c.asStaff<T>('staff_read', name, p);
const settle = async <T>(p: Promise<T>, fallback: T): Promise<T> => { try { return await p; } catch { return fallback; } };
const uuid = (c: Ctx, k = 'id') => { const v = c.params[k]; if (!v || !UUID.test(v)) throw new MobileError('That was not found.', 'not_found', 404); return v; };
const inbox = async <T = Row>(c: Ctx, body: Row): Promise<T> => {
  const r = await staffInbox(c.staff!.staff_id, (call, name, p) => c.asStaff(call, name, p), body);
  if (!r.ok) throw new MobileError(String(r.error ?? 'That did not work. Try again.'));
  return r.data as T;
};
const me = (c: Ctx) => read<{ name: string | null; role: string; owner?: boolean }>(c, 'whoami');
const learnId = (c: Ctx) => c.staff!.staff_id;

const modelOpts = (cat: Catalogue, first: string) => [{ value: '', label: first }, ...cat.types.flatMap((t) => t.models.map((m) => ({ value: m.slug, label: m.name })))];

function leadActions(l: Row, role: string, person: { sales?: Array<Row> } | null, models: Array<{ slug: string; name: string }>): ActionDef[] {
  const id = String(l.id), open = !['won', 'lost', 'spam'].includes(String(l.status)), out: ActionDef[] = [];
  const offer = mayOffer(String(l.status), ownSales(person?.sales as unknown as LeadSale[] | undefined));
  const theirs = !!l.offered_until && !l.offered_mine && role !== 'admin'; // the turn of a colleague (0181)
  if (open && !l.owner_id && !theirs) out.push(def('lead_claim', { id }));
  if (open && l.mine) out.push(def('lead_release', { id }));
  if (open && !theirs) out.push(def('lead_hold', { id }));
  const full = typeof l.phone === 'string' && !l.phone.includes('•');
  if (!full && l.phone && role === 'sales' && !l.phone_ask_open) out.push(def('lead_phone_ask', { id }));
  if (offer && l.kind === 'bulk') out.push(def('bulk_deal_create', { lead_id: id }));
  else if (offer && l.kind !== 'contact') {
    const q = l.quote as Row | null; const d = (l.device ?? {}) as Record<string, string | undefined>;
    let fields = def('offer_create').fields;
    const lines = (l.list as QuoteList | null | undefined)?.lines ?? [];
    fields = lines.length ? offerListFields(lines, fields) : q ? fields.filter((x) => !['model', 'storage', 'condition', 'carrier_locked'].includes(x.k)) : fields.map((x) => x.k === 'model' ? { ...x, kind: 'pick' as const, options: models.map((m) => ({ value: m.slug, label: m.name })), init: d.model ?? '' } : x.k === 'storage' ? { ...x, init: d.storage ?? '' } : x.k === 'condition' ? { ...x, init: d.condition ?? 'good' } : x);
    out.push(def('offer_create', { lead_id: id }, { fields }));
  }
  if (role === 'admin' && l.phone && Array.isArray(l.phone_people)) {
    const seen = Array.isArray(l.phone_unlocks) ? (l.phone_unlocks as Array<{ staff_id: string; name: string }>) : [];
    for (const u of seen) out.push(def('lead_phone_hide', { id, to: u.staff_id }, { label: `Hide the phone from ${u.name}` }));
    const hidden = (l.phone_people as Array<{ id: string; name: string }>).filter((x) => !seen.some((u) => u.staff_id === x.id));
    if (hidden.length) out.push(def('lead_phone_unlock', { id }, { fields: def('lead_phone_unlock').fields.map((x) => x.k === 'to' ? { ...x, options: hidden.map((p) => ({ value: p.id, label: p.name })) } : x) }));
  }
  if (open && full) for (const t of CALL_TAPS) out.push(def('lead_outcome', { id, result: t.result, again: t.again, lost_why: t.lost_why }, { label: `${t.label}: ${t.next.charAt(0).toLowerCase()}${t.next.slice(1)}` }));
  const calls = l.calls as { next: Row | null; open: Row | null; slots: Array<{ value: string; label: string }> } | undefined, next = calls?.next, slots = calls?.slots ?? [];
  const times = (name: string) => def(name).fields.flatMap((x) => x.k !== 'slot' ? [slots.length ? x : { ...x, label: x.label.replace('Or another time', 'Time') }] : slots.length ? [{ ...x, options: [{ value: '', label: 'Choose a time' }, ...slots] }] : []);
  const over = next?.started ? next : next ? null : calls?.open;
  if (over) out.push(def('call_outcome', { id: String(over.id) }));
  else if (next) out.push(def('call_move', { id: String(next.id) }, { fields: times('call_move') }), def('call_cancel', { id: String(next.id) }));
  else if (open && l.has_phone) { if (l.has_email && slots.length) out.push(def('call_link_send', { id })); out.push(def('call_book', { id }, { fields: times('call_book') })); }
  out.push(def('lead_note_add', { id }, { fields: def('lead_note_add').fields.map((x) => x.k === 'kind' ? { ...x, init: l.has_phone && !l.first_reply_at ? 'call' : 'note' } : x) }));
  if (open && l.email && offer && ['sell', 'bulk', 'ask_us'].includes(String(l.kind))) out.push(def('lead_ask_details', { id }), def('lead_decline', { id }));
  if (open) out.push(def('lead_set_status', { id }, { fields: def('lead_set_status').fields.map((x) => x.k === 'status' ? { ...x, init: String(l.status) } : x) }));
  return out;
}

const reachOf = (s: Row) => ({ status: String(s.status), email: (s.email as string | null) ?? null, phone: (s.phone as string | null) ?? null, seller_id: (s.seller_id as string | null) ?? null });
/** Set a wrong step right, as on the website's sale page: what this person may do, in words and forms. */
function stepFix(s: Row, role: string) {
  if (!['admin', 'sales', 'intake'].includes(role)) return null;
  const id = String(s.id), steps = s.steps as Step[] | undefined, fixes = ((s.step_fixes ?? []) as StepFix[]).map(fixLine), may = openSteps(steps), last = lastStep(steps);
  if (!steps?.length && !fixes.length) return null;
  return { title: STEP_TITLE, intro: may.length ? STEP_INTRO : shut(steps), stays: last?.stays ? `${last.name}: ${last.stays}` : null, fixes, acts: [
    ...(last && !last.stays ? [def('sale_step_undo', { id, step: last.step }, { label: `Undo "${last.name}"` })] : []),
    ...(may.length ? [def('sale_step_move', { id }, { fields: withOptions('sale_step_move', 'step', may.map((x) => ({ value: x.step, label: `${x.name}, ${shortWhen(x.at)}` })), may[0]!.step).map((x) => (x.k === 'at' ? { ...x, init: fieldTime(may[0]!.at).replace('T', ' ') } : x)) })] : [])] };
}
function saleActions(s: Row, role: string, evMissing: number): ActionDef[] {
  const id = String(s.id), status = String(s.status), admin = role === 'admin', sales = admin || role === 'sales', intake = admin || role === 'intake';
  const out: ActionDef[] = [];
  if (sales && ['requested', 'expired', 'declined'].includes(status) && mayReopen(s.same_request as Array<{ status: string; newer: boolean }>)) out.push(def('offer_send', { id }, { label: status === 'requested' ? 'Send the offer' : 'Reopen and send again' }));
  if (sales && status === 'offered') out.push(def('offer_resend', { id }));
  if (intake && ['accepted', 'label_sent', 'dropoff_booked'].includes(status) && s.signed) {
    out.push(def('label_set', { id }, { fields: def('label_set').fields.map((x) => x.k === 'carrier' ? { ...x, init: String(s.carrier ?? 'Canada Post') } : x.k === 'tracking' ? { ...x, init: String(s.tracking ?? '') } : x) }), def('dropoff_set', { id }), def('intake_receive', { id }));
  }
  if (intake && status === 'return_due') out.push(def('return_ship', { id }));
  if (intake && status === 'received') {
    out.push(def('intake_finish', { id }, { fields: def('intake_finish').fields.filter((x) => x.k !== 'evidence_override' || (admin && evMissing > 0)).map((x) => x.k === 'reason' ? { ...x, init: foundWords((s.devices as Parameters<typeof foundWords>[0]) ?? []) } : x) }));
  }
  const reach = reachOf(s);
  if (sales && contactOpen(reach)) out.push(def('sale_contact_set', { id }));
  if (sales && !noEmail(reach)) out.push(def('sale_message_send', { id }));
  if (sales && !noText(reach)) out.push(def('sale_text_send', { id }));
  if (sales && s.seller_id) out.push(def('seller_person_only', { id, on: s.person_only ? 'false' : 'true' }, s.person_only ? { label: 'Let the automatic messages start again' } : {}));
  if (maySignAgain(role, { status, signed: s.signed, sign_again: s.sign_again })) out.push(def('sale_sign_again', { id }, s.sign_again ? { label: 'Send the link again', fields: [] } : {}));
  out.push(def('sale_note_add', { id }));
  if (admin && ['paid_out', 'closed'].includes(status)) out.push(def('payout_correct', { sale_id: id }));
  if (sales && ['requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked'].includes(status)) out.push(def('offer_withdraw', { id }));
  return out;
}

export const staffSalesHandlers: Handler[] = [
  ...filesHandlers,
  ...staffOpsAdminHandlers,
  get('/staff/me', async (c) => { const w = await me(c); return { name: w.name ?? null, roles: [...new Set([...portalRoles(w.role), ...(w.owner ? ['admin'] : [])])] }; }),

  // /staff: the hub. The counts, the greeting, the newest leads and the open to-dos, each read on its own (one failed read leaves its part empty).
  get('/staff/today', async (c) => {
    const [who, today, todos, hi, chats, seen, cal] = await Promise.all([me(c), settle<{ ok: boolean; v: Row | null }>(read(c, 'today').then((x) => ({ ok: true, v: x })), { ok: false, v: null }), settle(read<Row[]>(c, 'todos_list'), [] as Row[]), settle(read<Row | null>(c, 'greeting'), null),
      settle(read<{ tag: string; groups: Array<{ grp: string; title: string; url: string | null; joined_at: string | null }> } | null>(c, 'work_chats'), null), settle(read<{ seen: string[] } | null>(c, 'release_seen'), null), settle(read<{ token: string | null; last_read_at?: string | null } | null>(c, 'dropoff_calendar'), null)]);
    const news = seen ? pickRelease(STAFF_NOTES, seen.seen) : null, groups = (chats?.groups ?? []).filter((g) => !g.joined_at && (g.url || who.role === 'admin')); // no link yet: nothing to join
    return { role: who.role, name: who.name ?? null, greeting: hi, counts_ok: today.ok, today: today.v, todos: todos.filter((x) => !x.done_at).slice(0, 10),
      news: news?.autoOpen ? { release: news.latest.release, summary: news.latest.summary, items: news.latest.items, act: def('release_seen_mark', { release: news.latest.release }) } : null,
      work_chats: groups.length ? { tag: chats!.tag, groups: groups.map((g) => ({ grp: g.grp, title: g.title, url: g.url, act: def('work_chat_confirm', { grp: g.grp }) })) } : null,
      calendar: cal ? calendarVM(cal, env.appUrl) : null,
      actions: { greeting: def('greeting_set', {}, { fields: def('greeting_set').fields.map((x) => ({ ...x, init: String(hi?.name ?? '') })) }), todo_close: def('todo_close') } };
  }),
  { method: 'POST', pattern: '/staff/desk/act', auth: 'staff', perMinute: 60, write: true, run: async (c) => {
    const a = readAct(c.body); if (!a.ok) throw new MobileError(a.message, 'bad_request', 400);
    // a step that waited for its photos carries a key (REQ-112): the same one sent twice is done once
    return once(c.headers.get('idempotency-key'), ownerOf.staff(c.staff!.staff_id), 'step', async () => {
      const r = await c.asStaff<Row>(a.admin ? 'admin_do' : 'staff_do', a.name, a.p);
      return { ok: true, message: a.name.startsWith('call_') && typeof r?.message === 'string' ? r.message : a.done, result: r && typeof r === 'object' ? r : {} };
    });
  } },

  get('/staff/leads', async (c) => {
    const scope = pickOf(c.query.get('scope'), LEAD_SCOPES, 'open');
    return { scope, ...(await read<{ rows: Row[]; counts: Row }>(c, 'leads_list', { scope })) };
  }),
  // emails nobody selling a device writes (0148): no lead, unless Sales say it is a customer
  get('/staff/leads-aside', async (c) => ({ rows: (await read<Row[]>(c, 'emails_set_aside')).map((e) => ({ ...e, why_text: WHY[String(e.why)] ?? String(e.why), act: e.why === 'code' ? null : def('email_to_lead', { id: String(e.id) }) })) })),
  get('/staff/leads-undelivered', async (c) => ({ rows: await read<Row[]>(c, 'emails_undelivered') })),
  get('/staff/leads/:id', async (c) => {
    const id = uuid(c);
    const [l, scripts, person, src, who] = await Promise.all([read<Row | null>(c, 'lead_get', { id }), read<Row[]>(c, 'call_scripts'), read<Row | null>(c, 'lead_person', { id }), settle(read<Row | null>(c, 'lead_extras', { id }), null), me(c)]);
    if (!l) throw new MobileError('That lead was not found.', 'not_found', 404);
    const models = ((person as { models?: Array<{ slug: string; name: string }> } | null)?.models) ?? [];
    return { lead: l, scripts, person, source: src, role: who.role, actions: leadActions(l, who.role, person as { sales?: Row[] } | null, models), merge: src ? [...(src.duplicate_of ? [src.duplicate_of as Row] : []), ...((src.repeats as Row[]) ?? [])].map((o) => def('lead_merge', { keep: src.duplicate_of && (o as Row).id === (src.duplicate_of as Row).id ? String((o as Row).id) : String(l.id), drop: src.duplicate_of && (o as Row).id === (src.duplicate_of as Row).id ? String(l.id) : String((o as Row).id) })) : [] };
  }),
  // the calls leads booked, and the hours they can pick from (0175)
  get('/staff/calls', async (c) => {
    const d = await read<{ admin: boolean; me: string; people: Array<{ id: string; name: string }>; hours: Row[]; off: Row[] } & Row>(c, 'calls_list'), people = d.people.map((p) => ({ value: p.id, label: p.name }));
    const who = (name: string, first: typeof people = []) => def(name).fields.flatMap((x) => x.k !== 'staff_id' ? [x] : d.admin ? [{ ...x, options: [...first, ...people], init: d.people.some((p) => p.id === d.me) ? d.me : '' }] : []);
    return { ...d, actions: { hours: def('call_hours_add', {}, { fields: who('call_hours_add') }), off: def('call_off_add', {}, { fields: who('call_off_add', [{ value: 'all', label: 'Everybody' }]) }), hours_remove: def('call_hours_remove'), off_remove: def('call_off_remove') } };
  }),
  get('/staff/dashboard', async (c) => { const days = Number(pickOf(c.query.get('days'), DAYS, '30')); return { days, ...(await read(c, 'sales_dashboard', { days })) }; }),
  get('/staff/quotes', async (c) => ({ rows: await read<Row[]>(c, 'quotes_list') })),
  get('/staff/business', async (c) => { const view = pickOf(c.query.get('view'), BUSINESS_VIEWS, 'open'); return { view, ...(await read<{ rows: Row[] }>(c, 'business_list', { view })) }; }),
  get('/staff/prices', async (c) => {
    const t = c.query.get('type') ?? ''; const type = /^[a-z-]{2,40}$/.test(t) ? t : 'iphone';
    const [d, who] = await Promise.all([read<{ rows: Row[]; types: Row[]; models: Array<{ slug: string; name: string }>; max_age_days: number }>(c, 'prices_list', { type }), me(c)]);
    return { type, role: who.role, ...d, actions: { reviewed: def('prices_reviewed', { type }), set: def('price_set', { model: '-', storage: '-', condition: '-' }), model_set: def('prices_model_set', { model: '-' }), add_model: who.role === 'admin' ? def('model_save', { type }) : null,
      shift: who.role === 'admin' && d.rows.length ? def('prices_shift', { type }, { fields: withOptions('prices_shift', 'model', [{ value: '', label: 'Every model of this type' }, ...d.models.filter((m) => d.rows.some((r) => r.model === m.slug)).map((m) => ({ value: m.slug, label: m.name }))]) }) : null } };
  }),
  { method: 'POST', pattern: '/staff/prices/import', auth: 'staff', perMinute: 10, write: true, run: async (c) => {
    const r = parsePriceCsv(String((c.body as { csv?: unknown })?.csv ?? '').slice(0, 200000)); if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    const out = await c.asStaff<{ rows: number }>('staff_do', 'prices_import', { rows: r.rows });
    return { ok: true, message: `${out.rows} prices imported.` };
  } },
  get('/staff/visitors', async (c) => {
    const v = c.query.get('vid') ?? ''; const vid = /^[A-Za-z0-9-]{8,64}$/.test(v) ? v : null;
    const [d, hist] = await Promise.all([read<Row>(c, 'visitors_live'), vid ? read<Row[]>(c, 'visitor_history', { vid }) : Promise.resolve(null)]);
    return { ...d, history: hist, vid, claim: def('lead_claim') };
  }),
  // The Live map in the app (REQ-112): the site's own map answer, and what each recent visitor looked at. `cities` is for builds before the map.
  get('/staff/live-map', async (c) => {
    const [d, who] = await Promise.all([read<{ minutes: number; visitors: Array<Row & { city: string | null; region: string | null; level: 'cold' | 'warm' | 'hot' }> }>(c, 'live_map', { list: true }), me(c)]);
    return { visitors: d.visitors, minutes: d.minutes, cities: byCity(d.visitors), claim: def('lead_claim'), map: await settle(liveMap.read({ id: c.staff!.staff_id, aal: 'aal2', role: who.role }), null) };
  }),
  // What the map asks by itself every few seconds. A refusal is `not_found`: the phone then takes the visitors off its screen.
  get('/staff/live-map/ask', async (c) => {
    const r = await askLiveMap({ id: c.staff!.staff_id, aal: 'aal2', role: (await me(c)).role }, c.query);
    if (r.status === 403) throw new MobileError('That was not found.', 'not_found', 404);
    if (r.status !== 200) throw new MobileError('The map could not be read.', 'rate', 503);
    return r.body;
  }, 120),

  get('/staff/sale-desk', async (c) => {
    const view = pickOf(c.query.get('view'), SALE_VIEWS, 'offers'); const q = (c.query.get('q') ?? '').trim().slice(0, 60) || null;
    const [d, who, cat] = await Promise.all([read<{ rows: Row[]; counts: Row }>(c, 'sales_list', { view, q }), me(c), catalogue()]);
    return { view, q, role: who.role, ...d, walk_in: who.role === 'admin' || who.role === 'sales' ? def('sale_walk_in', {}, { fields: withOptions('sale_walk_in', 'model', modelOpts(cat, 'Choose the model')) }) : null };
  }),
  get('/staff/sale-desk/:id', async (c) => {
    const id = uuid(c);
    const [s, ev, who] = await Promise.all([read<Row | null>(c, 'sale_get', { id }), read<{ missing_count: number; devices: Row[] }>(c, 'deduction_evidence', { sale_id: id }).catch(() => null), me(c)]);
    if (!s) throw new MobileError('That sale was not found.', 'not_found', 404);
    const { token: _t, ...rest } = s; // the seller's own page link (a capability) stays on the site; only the signed bill's PDF address goes out, as the site's staff page shows it
    const pdf_url = typeof _t === 'string' && /^[\w-]{20,}$/.test(_t) ? `${env.appUrl}/sale/${_t}/bill-of-sale` : null, bill_url = s.signed ? pdf_url : null;
    const replaced_urls = pdf_url ? Object.fromEntries(((s.replaced as Array<{ id: string }>) ?? []).map((r) => [r.id, `${pdf_url}?copy=${r.id}`])) : {};
    const admin = who.role === 'admin', intake = admin || who.role === 'intake', status = String(s.status);
    const devs = ((s.devices as Row[]) ?? []);
    const grades = ((s.grades as Array<{ id: string; label: string }>) ?? []);
    const deviceActions: Record<string, ActionDef[]> = {};
    for (const d of devs) {
      const did = String(d.id), list: ActionDef[] = [];
      if (intake && s.kind === 'bulk' && ['received', 'inspected'].includes(status)) list.push(def('intake_missing', { device_id: did, missing: d.missing ? 'false' : 'true' }, { label: d.missing ? 'It turned up: clear missing' : 'Not in the shipment' }));
      if (intake && !d.missing && !d.test_needed && ['received', 'inspected'].includes(status)) {
        list.push(def('intake_grade', { device_id: did }, { label: d.graded_at ? 'Change the grade' : 'Grade this device', fields: withOptions('intake_grade', 'condition', grades.map((g) => ({ value: g.id, label: g.label })), String(d.graded_condition ?? d.quoted_condition ?? '')).map((x) => x.k === 'imei' ? { ...x, init: String(d.imei ?? '') } : x.k === 'serial' ? { ...x, init: String(d.serial ?? '') } : x.k === 'note' ? { ...x, init: String(d.note ?? '') } : x.k === 'wipe_method' ? { ...x, init: String(d.wipe_method ?? '') } : x.k === 'lock_state' ? { ...x, init: d.lock_state === 'unknown' ? 'none' : String(d.lock_state) } : x) }));
      }
      const paid = ['paid_out', 'closed'].includes(status);
      if (intake && d.graded_at && !d.missing && (paid || (d.test_needed && ['received', 'inspected', 'final_offer_sent', 'final_offer_accepted'].includes(status)))) {
        list.push(def('intake_wipe', { device_id: did }, { label: d.wipe_method ? 'Change how it was erased' : 'Record how it was erased', fields: def('intake_wipe').fields.map((x) => ({ ...x, init: String(d.wipe_method ?? ''), options: paid ? x.options : x.options?.filter((o) => o.value !== 'destroyed') })) }));
      }
      if (intake && d.graded_at && d.imei_check !== 'clear' && (d.imei_check !== 'flagged' || admin)) list.push(def('imei_check_set', { device_id: did }, { fields: def('imei_check_set').fields.filter((x) => x.k !== 'reason' || d.imei_check === 'flagged') }));
      deviceActions[did] = list;
    }
    // REQ-029: the sale's and its seller's data checks with the answers (warnings only) and the reminder, as the website's pop-up
    const checks = ((s.data_checks as Array<{ key: string; severity: string; message: string; fix: string }>) ?? []).map((i) => {
      const subjectId = i.key.startsWith('sale_') ? id : String(s.seller_id ?? '');
      return { ...i, acts: i.severity === 'blocking' || !subjectId || who.role === 'intake' ? [] : [def('data_check_later', { key: i.key, subject_id: subjectId, answer: 'later' }), def('data_check_correct', { key: i.key, subject_id: subjectId, answer: 'correct' })] };
    });
    const checks_remind = checks.length && s.seller_id && who.role !== 'intake' ? def('data_check_remind', { id, subject: 'sale' }) : null;
    const certificate_url = bill_url && (s.certificate as { ready?: boolean } | null)?.ready ? bill_url.replace(/bill-of-sale$/, 'certificate') : null;
    // The bulk desk, the photo readings and the touch-ups of the website's sale page; each is read on its own, so one failure leaves only its part out.
    const finance = admin || who.role === 'finance', sales = admin || who.role === 'sales', list = ['requested', 'expired', 'declined'].includes(status);
    const [bulk, reads, edits] = await Promise.all([s.kind === 'bulk' && (sales || intake) ? settle(read<{ lines: Row[] } & Row | null>(c, 'bulk_get', { id }), null) : null,
      intake || finance ? settle(read<Row[]>(c, 'vision_for_sale', { sale_id: id }), [] as Row[]) : ([] as Row[]), intake ? settle(read<Row[]>(c, 'photo_edits_list', { sale_id: id }), [] as Row[]) : ([] as Row[])]);
    const bulkDesk = bulk ? { ...bulk, editable: list, import: list ? def('bulk_lines_import', { id }, { label: bulk.lines.length ? 'Replace the list' : 'Read the list' }) : null,
      lines: bulk.lines.map((l) => ({ ...l, set: list ? def('bulk_line_set', { id: String(l.id) }, { fields: def('bulk_line_set').fields.map((x) => (x.k === 'unit_cents' ? x : { ...x, init: String(l[x.k] ?? '') })) }) : null, remove: list ? def('bulk_line_remove', { id: String(l.id), remove: 'true' }) : null })),
      statement_url: bill_url && bulk.statement ? bill_url.replace(/bill-of-sale$/, 'statement') : null } : null;
    const photos = ((s.documents as Array<{ id: string; kind: string }>) ?? []).filter((p) => p.kind === 'intake_photo' || p.kind === 'device_photo');
    const media = { reads, touch_ups: intake ? photos.map((p) => ({ id: p.id, ask: def('photo_edit_request', { doc_id: p.id }),
      edits: edits.filter((e) => e.doc_id === p.id).map((e) => ({ ...e, approve: e.status === 'done' ? def('photo_edit_approve', { id: String(e.id), approve: 'true' }) : null, reject: e.status === 'done' ? def('photo_edit_reject', { id: String(e.id), approve: 'false' }) : null })) })) : [] };
    const pre = ['accepted', 'label_sent', 'dropoff_booked'].includes(status) && !!s.signed;
    return { bulk: bulkDesk, media, upload: { intake_photo: intake && status === 'received', label: intake && pre }, checks, checks_remind, reach_notes: sales ? [noEmail(reachOf(s)), noText(reachOf(s))].filter(Boolean) : [], sale: rest, bill_url, replaced_urls, certificate_url, evidence: ev, role: who.role, step_fix: stepFix(s, who.role), actions: saleActions(s, who.role, ev?.missing_count ?? 0), device_actions: deviceActions, test_link: intake && status === 'received' };
  }),

  // one inbox (0173): the same calls as the site's page, read with GET so that a screen can keep asking
  get('/staff/inbox', async (c) => {
    const [l, aside] = await Promise.all([inbox<Row>(c, { action: 'read', what: 'list', tab: pickOf(c.query.get('tab'), ['waiting', 'mine', 'all'], 'waiting'), q: (c.query.get('q') ?? '').slice(0, 80), from: Math.max(0, Number(c.query.get('from')) || 0) }), settle(read<Row[]>(c, 'emails_set_aside'), [] as Row[])]);
    return { ...l, aside: aside.length };
  }, 120),
  // write to everybody who waits (0181): the same preview and the same send as the site
  get('/staff/inbox/write', async (c) => read(c, 'waits_write_look')),
  { method: 'POST', pattern: '/staff/inbox/write', auth: 'staff', perMinute: 20, write: true, run: async (c) => {
    const r = await c.asStaff<WaitsSent>('staff_do', 'waits_write', waitsParams(c.body));
    return { ok: true, message: sentWords(r) };
  } },
  get('/staff/inbox/thread', async (c) => { const t = await inbox<Row>(c, { action: 'read', what: 'thread', c: c.query.get('c') ?? '' }); return { ...t, close: ((t.chats ?? []) as string[]).map((id) => def('chat_close', { id })) }; }, 120),
  get('/staff/inbox/find', async (c) => ({ rows: await inbox<Row[]>(c, { action: 'read', what: 'find', q: (c.query.get('q') ?? '').slice(0, 80) }) })),
  get('/staff/inbox/history', async (c) => inbox(c, { action: 'read', what: 'history', person: c.query.get('person') ?? '', only: c.query.get('only') ?? '', before: c.query.get('before') ?? '' })),
  { method: 'POST', pattern: '/staff/inbox', auth: 'staff', perMinute: 60, write: true, run: async (c) => {
    const b = c.body as Row | null;
    if (!b || typeof b !== 'object' || Array.isArray(b) || (b.action !== 'do' && b.action !== 'email')) throw new MobileError('That did not work. Try again.', 'bad_request', 400);
    return { ok: true, data: (await inbox<Row | undefined>(c, b)) ?? {} };
  } },
  // builds of the app from before the inbox still ask for these
  get('/staff/chats', async (c) => read(c, 'chats_list')),
  get('/staff/chats/:id', async (c) => {
    const id = uuid(c); const ch = await read<Row | null>(c, 'chat_get', { id });
    if (!ch) throw new MobileError('That chat was not found.', 'not_found', 404);
    return { chat: ch, reply: def('chat_reply', { id }), close: def('chat_close', { id }) };
  }, 120),
  get('/staff/unanswered', async (c) => read(c, 'unanswered_list')),
  // the desk search: what this role may open, from the database, and the pages of its menu
  get('/staff/search', async (c) => {
    const q = (c.query.get('q') ?? '').trim().slice(0, 60), who = await me(c);
    return { q, hits: q.length > 1 ? await read<Row[]>(c, 'desk_search', { q }) : [], pages: pagesLike(who.role, q).map((p) => ({ title: p.label, url: p.href })) };
  }),
  get('/staff/todos', async (c) => ({ rows: await read<Row[]>(c, 'todos_list'), add: def('todo_add'), close: def('todo_close'), snooze: def('todo_snooze') })),
  get('/staff/model', async (c) => {
    const w = await me(c); if (w.role !== 'admin' && w.role !== 'finance') throw new MobileError('This page is for Finance and Admin.', 'refused', 403);
    const d = await read<{ assumptions?: Array<{ key: string; unit: string; value: number | string }> }>(c, 'finance_model');
    // an Admin changes an assumption here, as on the site (dollars for a cents value, the number as typed otherwise)
    const set = w.role === 'admin' ? Object.fromEntries((d.assumptions ?? []).map((a) => [a.key, a.unit === 'cents' ? def('finance_assumption_set_cents', { key: a.key }, { fields: [{ ...def('finance_assumption_set_cents').fields[0]!, init: String(Number(a.value) / 100) }] }) : def('finance_assumption_set', { key: a.key }, { fields: [{ ...def('finance_assumption_set').fields[0]!, init: String(a.value) }] })])) : null;
    return { ...d, set };
  }),
  get('/staff/activity', async (c) => { const a = c.query.get('actor') ?? ''; const actor = UUID.test(a) ? a : null; return { actor, rows: await read<Row[]>(c, 'activity_list', actor ? { actor } : {}), bug: def('bug_report_add', { path: '/staff' }) }; }),
  // Bug reports: the site's staff_read bug_reports (own reports for every role, every report for Admin; the database decides). Triage is the site's admin_do bug_report_update.
  get('/staff/bug-reports', async (c) => { const status = pickOf(c.query.get('status'), BUG_STATUSES, 'open'); const [d, who] = await Promise.all([read<{ reports: Row[]; counts: Row }>(c, 'bug_reports', { status }), me(c)]); return { status, role: who.role, ...d }; }),
  get('/staff/bug-reports/:id', async (c) => {
    const id = uuid(c);
    const [b, who] = await Promise.all([read<Row | null>(c, 'bug_reports', { id }).catch(() => null), me(c)]);
    if (!b) throw new MobileError('That report was not found.', 'not_found', 404);
    const f = def('bug_report_update').fields;
    return { report: b, role: who.role, triage: who.role === 'admin' ? def('bug_report_update', { id }, { fields: f.map((x) => x.k === 'status' ? { ...x, init: String(b.status) } : x.k === 'fixed_in' ? { ...x, init: String(b.fixed_in ?? '') } : { ...x, init: String(b.admin_notes ?? '') }) }) : null };
  }),
  // A bug report's picture, for its reporter and Admins only (the database decides who may open the report).
  get('/staff/bug-reports/:id/shot/:n', async (c) => {
    const b = await read<{ screenshots?: Array<{ path: string }> } | null>(c, 'bug_reports', { id: uuid(c) }).catch(() => null), shot = b?.screenshots?.[Number(c.params.n)];
    const f = shot ? await store().get(shot.path).catch(() => null) : null;
    if (!f) throw new MobileError('That picture was not found.', 'not_found', 404);
    return { uri: `data:${f.contentType};base64,${Buffer.from(f.body).toString('base64')}` };
  }),
  // The result of a photo touch-up, for Intake and Admin only.
  get('/staff/photo-edit/:id', async (c) => {
    const id = uuid(c), w = await me(c); if (w.role !== 'admin' && w.role !== 'intake') throw new MobileError('That picture was not found.', 'not_found', 404);
    const f = await rpc<{ after: string | null; after_type: string | null } | null>('photo_edit_files', { p_id: id }), file = f?.after ? await store().get(f.after) : null;
    if (!f?.after || !file) throw new MobileError('That picture was not found.', 'not_found', 404);
    return { uri: `data:${f.after_type ?? 'image/jpeg'};base64,${Buffer.from(file.body).toString('base64')}` };
  }),
  get('/staff/scorecard', async (c) => {
    const [d, tips] = await Promise.all([read<Row>(c, 'scorecard'), settle(read(c, 'my_tips'), { total_cents: 0, month_cents: 0, rows: [] })]);
    return { ...d, tips, mode: def('staff_mode_set', {}, { fields: def('staff_mode_set').fields.map((x) => ({ ...x, init: String(d.mode_today ?? 'office') })) }) };
  }),

  // Academy and guide: the kit's learn functions with the staff id of the phone key, as the site's pages call them.
  get('/staff/academy', async (c) => learn.home(learnId(c))),
  get('/staff/academy/:slug', async (c) => {
    const slug = c.params.slug ?? ''; if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) throw new MobileError('That section was not found.', 'not_found', 404);
    return learn.section(learnId(c), slug);
  }),
  { method: 'POST', pattern: '/staff/academy/:slug/quiz', auth: 'staff', perMinute: 20, run: async (c) => {
    const slug = c.params.slug ?? ''; const a = (c.body as { answers?: unknown })?.answers;
    if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug) || !Array.isArray(a) || a.length < 1 || a.length > 100 || !a.every((n) => Number.isInteger(n) && n >= 0 && n < 20)) throw new MobileError('Answer every question, then send your answers.', 'bad_request', 400);
    return learn.attempt(learnId(c), slug, a as number[]);
  } },
  { method: 'POST', pattern: '/staff/academy/:slug/seen', auth: 'staff', perMinute: 60, run: async (c) => {
    const lesson = (c.body as { lesson?: unknown })?.lesson;
    if (typeof lesson !== 'string' || !UUID.test(lesson)) throw new MobileError('That lesson was not found.', 'not_found', 404);
    return learn.seen(learnId(c), lesson);
  } },
  get('/staff/guide', async (c) => {
    const guides = await learn.guides(learnId(c));
    return guides.map((g) => ({ portal: g.portal, title: g.title, blurb: g.blurb, sections: g.sections.map((s) => ({ slug: s.slug, title: s.title, blurb: s.blurb, blocks: htmlBlocks(s.html) })) }));
  })
];

