// The quote list on the phone (the site's src/lib/quote-list.ts): which devices, never a price. The server prices every line.
// Pure: the file on the phone is read and written by listStore.ts.
export interface QuoteRef { quote_id?: string | null; model: string; storage: string | null; condition: string; carrier_locked: boolean; quantity: number }
export interface QuoteLine extends QuoteRef { ask_us: boolean; model_name: string; condition_label: string; unit_price_cents: number | null; valid_until: string | null; repriced?: boolean }
export interface QuoteList { lines: QuoteLine[]; total_cents: number; devices: number; ask_us_devices: number; valid_until: string | null; threshold: number; route: 'online' | 'business'; title: string }

export const refOf = (l: QuoteRef): QuoteRef => ({ ...(l.quote_id ? { quote_id: l.quote_id } : {}), model: l.model, storage: l.storage, condition: l.condition, carrier_locked: l.carrier_locked, quantity: l.quantity });
export const lineDetail = (l: Pick<QuoteLine, 'storage' | 'condition_label' | 'carrier_locked'>) => [l.storage, l.condition_label, l.carrier_locked ? 'carrier locked' : null].filter(Boolean).join(', ');
export const kindOf = (l: Pick<QuoteList, 'route' | 'devices' | 'ask_us_devices'>): 'sell' | 'bulk' | 'ask_us' => (l.route === 'business' ? 'bulk' : l.ask_us_devices >= l.devices ? 'ask_us' : 'sell');
/** What we pay: the cents show when there are any. */
export const cash = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The saved file as a list, or empty when it cannot be read. The server checks each line again. */
export function readRefs(text: string | null): QuoteRef[] {
  try { const v = JSON.parse(text ?? 'null') as unknown; return Array.isArray(v) ? (v as QuoteRef[]).filter((x) => x && typeof x.model === 'string' && typeof x.condition === 'string' && Number.isInteger(x.quantity)).map(refOf) : []; } catch { return []; }
}
/** The devices with no price yet, in words, or an empty string. */
export function askNote(l: QuoteList): string {
  if (!l.ask_us_devices || !l.total_cents) return '';
  return l.ask_us_devices === 1 ? 'One device has no price online yet: a person prices it for you, and it is not in the total.' : `${l.ask_us_devices} devices have no price online yet: a person prices them for you, and they are not in the total.`;
}
/** The line above the send form. */
export function summaryOf(l: QuoteList): string {
  const kind = kindOf(l), total = l.total_cents ? cash(l.total_cents) : '';
  return [kind === 'bulk' ? `Your list of ${l.devices} devices${total ? `, ${total} at today's prices,` : ''} goes with this request, so you do not type it again.` : kind === 'ask_us' ? `${l.title}. We send you an offer for ${l.devices === 1 ? 'it' : 'them'}.` : `${total} for your ${l.title}. This quote is carried into your request.`, askNote(l)].filter(Boolean).join(' ');
}
