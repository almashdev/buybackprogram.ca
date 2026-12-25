// The quote list: several devices, each its own model, storage, condition, carrier lock and count, sent as one request.
// The database prices every line and holds the prices; what a browser or a phone sends is only which devices.
export interface QuoteRef { quote_id?: string | null; model: string; storage: string | null; condition: string; carrier_locked: boolean; quantity: number }
export interface QuoteLine extends QuoteRef { ask_us: boolean; model_name: string; condition_label: string; unit_price_cents: number | null; line_cents: number | null; valid_until: string | null; repriced?: boolean; expired?: boolean; n?: number }
export interface QuoteList { lines: QuoteLine[]; total_cents: number; devices: number; ask_us_devices: number; valid_until: string | null; expired?: boolean; threshold?: number; route?: 'online' | 'business'; title?: string }
export const MAX_COUNT = 2000;

/** The words a person agrees to when they ask for a price alert. Kept with the request as the record of consent. */
export const WATCH_CONSENT = 'Email me when the price of this device goes up. I can stop it in one click at any time.';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The devices in a request, cleaned. Null when the list is empty, too long to read, or a line is not a device. Prices are never read. */
export function cleanItems(v: unknown): QuoteRef[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 100) return null;
  const out: QuoteRef[] = [];
  for (const x of v as unknown[]) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const model = typeof o.model === 'string' && /^[a-z0-9-]{2,80}$/.test(o.model) ? o.model : null;
    const condition = typeof o.condition === 'string' && /^(like-new|good|fair|broken)$/.test(o.condition) ? o.condition : null;
    const storage = o.storage === null || o.storage === undefined || o.storage === '' ? null : typeof o.storage === 'string' && /^[0-9]{1,4}(GB|TB)$/.test(o.storage) ? o.storage : undefined;
    const quantity = Number.isInteger(o.quantity) && (o.quantity as number) >= 1 && (o.quantity as number) <= MAX_COUNT ? (o.quantity as number) : null;
    if (!model || !condition || storage === undefined || !quantity) return null;
    out.push({ ...(typeof o.quote_id === 'string' && UUID.test(o.quote_id) ? { quote_id: o.quote_id } : {}), model, storage, condition, carrier_locked: o.carrier_locked === true, quantity });
  }
  return out;
}
export const refOf = (l: QuoteRef): QuoteRef => ({ ...(l.quote_id ? { quote_id: l.quote_id } : {}), model: l.model, storage: l.storage, condition: l.condition, carrier_locked: l.carrier_locked, quantity: l.quantity });
/** "128GB, Good, carrier locked": the line under the model name. */
export const lineDetail = (l: Pick<QuoteLine, 'storage' | 'condition_label' | 'carrier_locked'>): string => [l.storage, l.condition_label, l.carrier_locked ? 'carrier locked' : null].filter(Boolean).join(', ');
/** What the send button makes: a bulk enquiry from the threshold up, an "ask us" request when nothing has a price, else a sell request. */
export const leadKindOf = (l: Pick<QuoteList, 'route' | 'devices' | 'ask_us_devices'>): 'sell' | 'bulk' | 'ask_us' => (l.route === 'business' ? 'bulk' : l.ask_us_devices >= l.devices ? 'ask_us' : 'sell');
/** The devices in a form post, and what the post is about (so the same form sent twice is one lead). items is undefined when the list could not be read. */
export function leadItems(raw: Record<string, unknown>, kind: string): { items: QuoteRef[] | null | undefined; about: string } {
  const t = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const one = t(raw.quote_id, 36) ?? t(raw.item, 10) ?? t(raw.model_name, 80) ?? '';
  if (raw.items === undefined || raw.items === null || !['sell', 'bulk', 'ask_us'].includes(kind)) return { items: null, about: one };
  const items = cleanItems(raw.items);
  return items ? { items, about: JSON.stringify(items.map((i) => i.quote_id ?? [i.model, i.storage, i.condition, i.carrier_locked, i.quantity])) } : { items: undefined, about: '' };
}
export const LIST_UNREAD = 'Your device list could not be read. Check it, then send it again.';

interface SoldDevice { model_name: string; storage: string | null; quoted: string; graded: string | null; unit_cents: number; final_unit_cents: number | null; missing?: boolean }
export interface PriceRow { name: string; detail: string; each: boolean; cents: number; was_cents: number | null }
/** The devices of a sale as price rows: equal devices in one row. final: the price after inspection, with the first price when it changed. */
export function priceRows(ds: SoldDevice[], final = false): PriceRow[] {
  const groups = new Map<string, { d: SoldDevice; n: number }>();
  for (const d of ds) {
    const k = [d.model_name, d.storage, d.quoted, d.unit_cents, ...(final ? [d.graded, d.final_unit_cents, d.missing] : [])].join('|');
    const g = groups.get(k); if (g) g.n++; else groups.set(k, { d, n: 1 });
  }
  return [...groups.values()].map(({ d, n }) => {
    const now = !final ? d.unit_cents : d.missing ? 0 : d.final_unit_cents ?? d.unit_cents;
    return { name: `${d.model_name}${n > 1 ? ` x ${n}` : ''}`, detail: [d.storage, final && d.missing ? 'not in the parcel' : d.quoted].filter(Boolean).join(', '), each: n > 1, cents: now, was_cents: now !== d.unit_cents ? d.unit_cents : null };
  });
}
