import { safeGlance, sayer, textProblem, timeWords, type Board, type BoardChoice, type BoardRow, type GlanceIcon, type GlanceLook, type GlanceView, type Live, type Vocab } from '@almash/kit/glance';

// What the phone shows outside the app (REQ-120): the widget and the Lock Screen and Dynamic Island card, from the facts of
// app.glance_facts (0112). A Lock Screen is public, so every text is one of these phrases with a model of our own list, a count or
// a time in it; the kit takes out anything else. Pure: the app's routes and the minute tick share it.
const say = {
  sales: 'Your sales', work: 'Your work', nothing: 'Nothing else needs you', device: 'Your device', aDevice: 'Device', devices: '{n} devices', by: '{item}, by {time}',
  dropoff: 'Drop-off', dropoffOf: 'Drop-off, {item}', dropoffDevice: 'Drop-off, your device', dropoffMany: 'Drop-off, {n} devices', bookedFor: 'Booked for {time}',
  // what waits for the seller: the word to read first, then the line of a row
  offer: 'Offer ready', final_offer: 'Final offer', sign: 'Sign the sale', ship: 'Ship it', payout: 'Choose payout', id: 'Add your ID',
  offerRow: 'Accept your offer', final_offerRow: 'Answer your final offer', signRow: 'Sign the bill of sale', shipRow: 'Ship it with our label', payoutRow: 'Choose how we pay you', idRow: 'Add a photo of your ID', yourPayout: 'Your payout',
  // where a sale stands when nothing waits for the seller
  requested: 'Offer coming', accepted: 'Accepted', checking: 'Checking', payoutNext: 'Payout next', returning: 'Coming back',
  checkCard: 'Device check under way', finalCard: 'Your final offer is ready', answerBy: 'Answer by {time}', payoutCard: 'Your payout is next', returnCard: 'On its way back to you',
  // staff
  waiting: 'waiting for you', waits: 'waits for you', clear: 'Nothing is waiting', lead: 'New lead', chat: 'Chat', chatRow: 'Waiting for a reply', price: 'Send the offer', check: 'Check the device',
  back: 'Send it back', arrange: 'Send a label or book a drop-off', pay: 'Send the payout', approve: 'Approve the payout', idCheck: 'ID check', idCheckRow: 'Look at the photo',
  // the boards a staff member can pick (Edit Widget, Show), and the mark in the corner
  replies: 'Leads and chats', offers: 'Offers to send', bench: 'Devices to handle', payouts: 'Payouts', ids: 'ID checks', dropoffs: 'Drop-offs', noDropoff: 'No drop-off booked', late: '{n} late', lastDay: 'Last day'
} as const;
type Key = keyof typeof say;
export const PHRASES: Readonly<Record<string, string>> = say;

let held: { key: string; v: Vocab } | null = null;
/** The phrases with the model names of the site as items. A name that may not stand on a Lock Screen (too long, or it reads like an address) is left out: that device is "Your device". */
export function vocabOf(models: readonly string[]): Vocab {
  const key = models.join('\n');
  if (held?.key !== key) held = { key, v: { phrases: say, items: models.filter((m) => m && !textProblem(m, { phrases: {}, items: [m] }, 40)) } };
  return held.v;
}

/** One device (its model, and the photo of a listing of that model when one is public now) or how many. */
export interface Thing { n: number; item: string | null; photo: string | null }
export type Need = 'offer' | 'final_offer' | 'sign' | 'ship' | 'payout' | 'id';
export interface SellerSale extends Thing { id: string; status: string; dropoff_at: string | null; answer_by: string | null; needs: Need[] }
export interface Waiting extends Thing { what: 'lead' | 'chat' | 'price' | 'check' | 'return' | 'arrange' | 'payout' | 'approve' | 'id'; id: string }
export type Group = 'reply' | 'offer' | 'device' | 'payout' | 'id';
export type GlanceFacts =
  | { kind: 'seller'; sales: SellerSale[] }
  | { kind: 'staff'; role: string; waiting: number; late: number; first: Waiting[]; groups: Partial<Record<Group, { n: number; late: number; first: Waiting[] }>>; next: Array<Thing & { id: string; at: string }> }
  | { kind: 'nobody' };

const clock = timeWords('America/Toronto');
const when = (iso: string | null, now: number): string => { if (!iso) return ''; const d = clock.day(iso, now); return d === 'Today' ? clock.clock(iso) : d; };
const ahead = (iso: string | null, now: number) => (iso && Date.parse(iso) > now ? iso : null);
/** A clock on the widget only for the last half day: "71:59:00" says nothing. */
const soon = (iso: string | null, now: number) => (iso && Date.parse(iso) - now < 12 * 3600_000 ? ahead(iso, now) : null);
/** The small copy of a listing's photo (src/server/shop.ts), about 256 pixels. */
export const picOf = (x: Thing): { pic?: string } => (x.photo ? { pic: `/shop-photo/${x.photo}?w=256` } : {});

const ORDER: Need[] = ['final_offer', 'offer', 'sign', 'ship', 'payout', 'id'];
const NEED_ICON: Record<Need, GlanceIcon> = { offer: 'done', final_offer: 'alert', sign: 'done', ship: 'box', payout: 'done', id: 'person' };
const STAGE: Record<string, Key> = { requested: 'requested', accepted: 'accepted', label_sent: 'accepted', dropoff_booked: 'dropoff', received: 'checking', inspected: 'payoutNext', final_offer_sent: 'final_offer', final_offer_accepted: 'payoutNext', return_due: 'returning' };

function seller(f: Extract<GlanceFacts, { kind: 'seller' }>, now: number, v: Vocab): { board: Board | null; live: Live[] } {
  const t = sayer(v), known = (s: SellerSale) => s.n === 1 && !!s.item && !!v.items?.includes(s.item);
  const thing = (s: SellerSale) => (s.n > 1 ? t('devices', { n: s.n }) : known(s) ? s.item! : say.device);
  const drop = (s: SellerSale) => { const x = s.n > 1 ? t('dropoffMany', { n: s.n }) : known(s) ? t('dropoffOf', { item: s.item! }) : say.dropoffDevice; return x.length <= 40 ? x : say.dropoffDevice; };
  const at = (s: SellerSale) => `/account/sales/${s.id}`;
  const booked = f.sales.filter((s) => s.status === 'dropoff_booked' && ahead(s.dropoff_at, now)).sort((a, b) => Date.parse(a.dropoff_at!) - Date.parse(b.dropoff_at!));
  // the payout choice and the ID are the person's, not one sale's: said once
  const once = new Set<Need>();
  const needs = f.sales.flatMap((s) => s.needs.map((need) => ({ s, need }))).sort((a, b) => ORDER.indexOf(a.need) - ORDER.indexOf(b.need) || Date.parse(a.s.answer_by ?? '9999-01-01') - Date.parse(b.s.answer_by ?? '9999-01-01'))
    .filter(({ need }) => { if (need !== 'payout' && need !== 'id') return true; if (once.has(need)) return false; once.add(need); return true; });
  const needRow = ({ s, need }: { s: SellerSale; need: Need }): BoardRow => (need === 'payout'
    ? { title: say.yourPayout, note: say.payoutRow, time: '', icon: 'done', tone: 'warn', path: '/account/profile' }
    : { title: thing(s), note: say[`${need}Row`], time: need === 'offer' || need === 'final_offer' ? when(ahead(s.answer_by, now), now) : '', icon: NEED_ICON[need], tone: 'warn', path: at(s), ...picOf(s) });
  const stageRow = (s: SellerSale): BoardRow => ({ title: thing(s), note: say[STAGE[s.status] ?? 'accepted'], time: when(ahead(s.dropoff_at, now), now), icon: s.dropoff_at ? 'calendar' : 'clock', tone: 'quiet', path: at(s), ...picOf(s) });

  const live: Live[] = [...f.sales].sort((a, b) => Number(b.status === 'final_offer_sent') - Number(a.status === 'final_offer_sent') || Date.parse(a.dropoff_at ?? '9999-01-01') - Date.parse(b.dropoff_at ?? '9999-01-01')).flatMap((s): Live[] => {
    const card = (icon: GlanceIcon, title: string, step: string, short: Key, endsAt: string | null = null): Live[] => [{ kind: 'sale', id: s.id, icon, title, step, short: say[short], startsAt: null, endsAt, staleAt: null, path: at(s) }];
    switch (s.status) {
      case 'dropoff_booked': return s.dropoff_at ? card('calendar', drop(s), t('bookedFor', { time: clock.clock(s.dropoff_at) }), 'dropoff', s.dropoff_at) : [];
      case 'received': return card('box', say.checkCard, thing(s), 'checking');
      case 'final_offer_sent': return card('alert', say.finalCard, ahead(s.answer_by, now) ? t('answerBy', { time: when(s.answer_by, now) }) : thing(s), 'final_offer');
      case 'inspected': case 'final_offer_accepted': return card('done', say.payoutCard, thing(s), 'payoutNext');
      case 'return_due': return card('route', say.returnCard, thing(s), 'returning');
      default: return [];
    }
  });
  if (!f.sales.length) return { board: null, live };
  const b = booked[0], n = b ? undefined : needs[0], s = b ?? n?.s ?? f.sales[0]!;
  const by = n && known(s) && ahead(s.answer_by, now) && (n.need === 'offer' || n.need === 'final_offer') ? t('by', { item: s.item!, time: when(s.answer_by, now) }) : '';
  const lead: Board['lead'] = b ? { value: when(b.dropoff_at, now), label: drop(b), icon: 'calendar', tone: 'brand', until: soon(b.dropoff_at, now), path: at(b), ...picOf(b) }
    : n ? { value: say[n.need], label: by && by.length <= 40 ? by : thing(s), icon: NEED_ICON[n.need], tone: 'warn', until: null, path: needRow(n).path, ...picOf(s) }
      : { value: say[STAGE[s.status] ?? 'accepted'], label: thing(s), icon: 'clock', tone: 'brand', until: null, path: at(s), ...picOf(s) };
  const shown = new Set([s.id, ...needs.map((x) => x.s.id)]);
  const rows = [...needs.filter((x) => x !== n).map(needRow), ...f.sales.filter((x) => !shown.has(x.id)).map(stageRow)].slice(0, 3);
  // an offer that ends within a day
  const last = needs.some(({ s: x, need }) => (need === 'offer' || need === 'final_offer') && ahead(x.answer_by, now) && Date.parse(x.answer_by!) - now < 24 * 3600_000);
  return { board: { title: say.sales, path: '/account', lead, rows, nothing: say.nothing, ...(last ? { chip: { text: say.lastDay, tone: 'warn' as const } } : {}) }, live };
}

const WORK: Record<Waiting['what'], { note: Key; icon: GlanceIcon; path: (id: string) => string; title?: Key }> = {
  // a widget takes plain addresses only, and this one opens the chat in the inbox
  lead: { note: 'lead', icon: 'person', path: (id) => `/staff/leads/${id}` }, chat: { note: 'chatRow', icon: 'chat', path: (id) => `/staff/chats/${id}`, title: 'chat' },
  price: { note: 'price', icon: 'alert', path: (id) => `/staff/sales/${id}` }, check: { note: 'check', icon: 'box', path: (id) => `/staff/sales/${id}` },
  return: { note: 'back', icon: 'route', path: (id) => `/staff/sales/${id}` }, arrange: { note: 'arrange', icon: 'print', path: (id) => `/staff/sales/${id}` },
  payout: { note: 'pay', icon: 'done', path: () => '/staff/payouts' }, approve: { note: 'approve', icon: 'alert', path: () => '/staff/payouts' },
  id: { note: 'idCheckRow', icon: 'person', path: () => '/staff/identity', title: 'idCheck' }
};
/** The boards a role can pick, each with the page it opens. */
const GROUPS: ReadonlyArray<{ group: Group; name: Key; path: string; roles: readonly string[] }> = [
  { group: 'reply', name: 'replies', path: '/staff/leads', roles: ['admin', 'sales'] }, { group: 'offer', name: 'offers', path: '/staff/sales', roles: ['admin', 'sales'] },
  { group: 'device', name: 'bench', path: '/staff/intake', roles: ['admin', 'intake'] }, { group: 'payout', name: 'payouts', path: '/staff/payouts', roles: ['admin', 'finance'] },
  { group: 'id', name: 'ids', path: '/staff/identity', roles: ['admin', 'finance'] }
];
function staff(f: Extract<GlanceFacts, { kind: 'staff' }>, now: number, v: Vocab): { board: Board; more: BoardChoice[]; live: Live[] } {
  const t = sayer(v), thing = (x: Thing) => (x.n > 1 ? t('devices', { n: x.n }) : x.item && v.items?.includes(x.item) ? x.item : say.aDevice);
  const next = f.next.map((x): BoardRow => ({ title: thing(x), note: say.dropoff, time: when(x.at, now), icon: 'calendar', tone: 'brand', path: `/staff/sales/${x.id}`, ...picOf(x) }));
  const row = (x: Waiting): BoardRow => { const w = WORK[x.what]; return { title: w.title ? say[w.title] : thing(x), note: say[w.note], time: '', icon: w.icon, tone: 'quiet', path: w.path(x.id), ...picOf(x) }; };
  const count = (title: string, path: string, n: number, late: number, rows: BoardRow[]): Board => ({ title, path, lead: { value: String(Math.min(n, 9999)), label: n === 0 ? say.clear : n === 1 ? say.waits : say.waiting, icon: n ? 'alert' : 'done', tone: n ? 'brand' : 'good', until: null, path },
    rows, nothing: say.nothing, ...(late ? { chip: { text: t('late', { n: Math.min(late, 999) }), tone: 'bad' as const } } : {}) });
  const first = f.first.map(row), d = f.next[0];
  // every choice of the role is always there, also with nothing in it: a widget that shows one keeps showing it
  const more: BoardChoice[] = GROUPS.filter((g) => g.roles.includes(f.role)).map((g) => { const x = f.groups[g.group]; return { name: say[g.name], board: count(say[g.name], g.path, x?.n ?? 0, x?.late ?? 0, (x?.first ?? []).map(row)) }; });
  more.push({ name: say.dropoffs, board: { title: say.dropoffs, path: '/staff/sales', rows: next.slice(1, 4), nothing: say.nothing,
    lead: d ? { value: when(d.at, now), label: thing(d), icon: 'calendar', tone: 'brand', until: soon(d.at, now), path: `/staff/sales/${d.id}`, ...picOf(d) } : { value: '0', label: say.noDropoff, icon: 'calendar', tone: 'good', until: null, path: '/staff/sales' } } });
  return { board: count(say.work, '/staff', f.waiting, f.late, [...next.slice(0, 1), ...first.slice(0, next.length ? 2 : 3), ...next.slice(1)].slice(0, 3)), more, live: [] };
}

/** The phone's view of one person, with everything that may not be on a Lock Screen taken out. `models`: every model name of the site. */
export function glanceView(f: GlanceFacts, models: readonly string[], now = Date.now()): { view: GlanceView; refused: string[] } {
  const v = vocabOf(models);
  const x = f.kind === 'seller' ? seller(f, now, v) : f.kind === 'staff' ? staff(f, now, v) : { board: null, live: [] };
  return safeGlance({ at: new Date(now).toISOString(), ...x }, v);
}

const text = (x: unknown, n: number): string | null => (typeof x === 'string' && x.length > 0 && x.length <= n && !/\s/.test(x) ? x : null);
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const hex = (x: unknown) => { const s = text(x, 600); return s && /^[0-9a-f]{20,600}$/i.test(s) ? s : null; };
const token = (x: unknown) => { const s = text(x, 4096); return s && s.length >= 20 ? s : null; };
/** What the app may say about its phone. No token: the view is still answered, nothing is kept. */
export function readGlancePhone(b: unknown) {
  const o = obj(b);
  return { token: token(o.token), platform: o.platform === 'android' ? 'android' : 'ios', app: /^\d{1,4}(\.\d{1,4}){1,2}$/.test(String(o.app)) ? String(o.app) : null, start: hex(o.start), draws: o.draws !== false };
}
export function readGlanceCard(b: unknown): Record<string, unknown> | null {
  const o = obj(b), tk = token(o.token);
  if (!tk) return null;
  if (o.over === 'swiped' || o.over === 'done') return { token: tk, over: o.over };
  const key = text(o.key, 100), activity = text(o.activity, 80);
  return key && /^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$/.test(key) && activity ? { token: tk, key, activity, live: hex(o.live) } : null;
}

/** The card's colours when the server starts it (the app's own: apps/buyback-native/src/brand.ts; a test keeps them the same). */
export const LOOK: GlanceLook = { name: 'BuyBack', scheme: 'buyback', symbol: 'iphone',
  light: { bg: '#FFFFFF', card: '#F1F3F6', text: '#0F1B2D', dim: '#4B5563', brand: '#0F1B2D', good: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' },
  dark: { bg: '#111F33', card: '#182A44', text: '#ECF0F5', dim: '#A9B5C4', brand: '#F59E0B', good: '#6FCF9F', warn: '#F0A060', bad: '#F08A80' } };
/** The first app version that can draw a card. */
export const GLANCE_MIN_APP = '1.1.0';
