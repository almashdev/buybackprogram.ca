// REQ-082 / SEO data section F: the data cards of a sell page (offer, trade-in, cash-for). Each card is built from a
// figure we hold (the price table, the public settings, the place facts, the inspection checklists) or from a cited
// place dataset in the kit (@almash/kit/place-data). A card whose data is missing is left out: nothing is guessed.
// Pure functions: the page loads the facts and passes them in, so the tests need no database.
import { makeCtx, placeBoard, type PlaceRef, type Source } from '@almash/kit/place-data';
import type { VizSection } from '@almash/kit/seo-viz';

export interface BlockFacts {
  name: string;
  prices: Array<{ storage: string; condition: string; label: string; price_cents: number; set_on: string }>;
  one: { storage: string; condition: string } | null;
  updatedOn: string | null;
  history: { changes: number; min_cents: number | null; max_cents: number | null } | null;
  conditions: Array<{ id: string; label: string; summary: string; checklist: string[] }>;
  site: { payout_methods_text: string; payout_time_text: string; dropoff_enabled: boolean; dropoff_area_text: string; quote_valid_days: number; bulk_min_devices: number };
  place: { name: string; days_min: number; days_max: number; carrier_confirmed: boolean } | null;
}
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString('en-CA')}`;
const SRC_TABLE = 'Our price table';

/** F2: the offer for each condition at one storage size (the chosen one, else the size priced in most conditions). */
export function offerBars(f: BlockFacts): VizSection | null {
  if (!f.prices.length) return null;
  const count = (st: string) => f.prices.filter((p) => p.storage === st).length;
  const storage = f.one?.storage ?? [...new Set(f.prices.map((p) => p.storage))].sort((a, b) => count(b) - count(a) || parseInt(b) - parseInt(a))[0]!;
  const rows = f.prices.filter((p) => p.storage === storage);
  if (rows.length < 2) return null;
  const top = Math.max(...rows.map((r) => r.price_cents));
  return { id: 'offer-by-condition', heading: 'What we pay by condition', icon: 'dollar',
    paras: [`Our offer for the ${f.name} with ${storage}, by condition. ${SRC_TABLE}${f.updatedOn ? `, last set ${f.updatedOn}` : ''}.`],
    chart: { caption: `Offer by condition, ${storage}`, bars: rows.map((r) => ({ label: r.label, value: r.price_cents, text: usd(r.price_cents) })), max: top },
    stats: [{ value: usd(top), label: `Best offer at ${storage}`, key: true }, ...(f.prices.length ? [{ value: String(new Set(f.prices.map((p) => p.storage)).size), label: 'Storage sizes priced' }] : [])] };
}

/** F3: how often the price moved, with the lowest and highest offer on record. Needs at least one recorded change. */
export function priceHistory(f: BlockFacts): VizSection | null {
  const h = f.history; if (!h || h.changes < 1 || h.min_cents === null || h.max_cents === null) return null;
  return { id: 'price-history', heading: 'How the offer has moved', icon: 'chart',
    paras: [`We keep every change to the ${f.name} price. The offer has changed ${h.changes} ${h.changes === 1 ? 'time' : 'times'}. ${SRC_TABLE} history.`],
    stats: [{ value: String(h.changes), label: 'Price changes on record', key: true }, { value: usd(h.min_cents), label: 'Lowest offer on record' }, { value: usd(h.max_cents), label: 'Highest offer on record', key: true }] };
}

/** F15 and F26: what each condition means and what lowers the offer (the inspection checklists we use). */
export function inspection(f: BlockFacts): VizSection | null {
  const used = f.conditions.filter((c) => f.prices.some((p) => p.condition === c.id) && c.summary);
  if (!used.length) return null;
  return { id: 'condition-guide', heading: 'What each condition means', icon: 'check',
    paras: ['We grade every device against this checklist when it arrives. The offer holds when the device matches the grade you chose.'],
    table: { head: ['Condition', 'What we look for'], rows: used.map((c) => [c.label, [c.summary, ...c.checklist.slice(0, 2)].join(' ')]) } };
}

/** F16, F28: payout method and timing, and how long a quote holds (public settings). */
export function payout(f: BlockFacts): VizSection | null {
  const { payout_methods_text: how, payout_time_text: when, quote_valid_days: days } = f.site;
  if (!how && !when) return null;
  return { id: 'payout', heading: 'How and when you are paid', icon: 'clock',
    paras: [`${how ? `We pay by ${how}` : 'We pay by the method we list'}${when ? `, ${when}` : ''}.`],
    timeline: [{ when: 'Day 0', title: 'Get your quote', sub: `It holds for ${days} days` }, { when: 'Next', title: 'Send the device', sub: f.site.dropoff_enabled && f.site.dropoff_area_text ? `Mail it in or drop it off: ${f.site.dropoff_area_text}` : 'We email a prepaid label' }, { when: 'On arrival', title: 'We inspect it', sub: 'The grade is checked against the guide above' }, { when: 'After the check', title: 'You are paid', sub: when || how }],
    stats: [{ value: `${days} days`, label: 'Quote holds for', key: true }] };
}

/** F13, F14, F20: carrier lock, wipe steps and data erasure (our process; the same on every device page). */
export function prepare(): VizSection {
  return { id: 'before-you-send', heading: 'Before you send it', icon: 'lock',
    paras: ['Four steps keep your data safe and the offer firm. We erase every device again on arrival.'],
    timeline: [{ when: '1', title: 'Back up', sub: 'Copy photos and files to your own account' }, { when: '2', title: 'Sign out', sub: 'Sign out of your Apple, Google or Samsung account and turn off Find My' }, { when: '3', title: 'Check the lock', sub: 'Make sure it is not locked to a carrier or on a payment plan' }, { when: '4', title: 'Erase it', sub: 'Reset the device to factory settings' }] };
}

/** F29: the days a device takes to reach us from a place (our shipping table per place). */
export function transit(f: BlockFacts): VizSection | null {
  const p = f.place; if (!p || !(p.days_min > 0) || p.days_max < p.days_min) return null;
  return { id: 'transit', heading: `Mailing from ${p.name}`, icon: 'truck',
    paras: [`A prepaid label gets the device from ${p.name} to us in ${p.days_min === p.days_max ? `${p.days_min} days` : `${p.days_min} to ${p.days_max} days`}. Our shipping table for the place.`],
    stats: [{ value: p.days_min === p.days_max ? String(p.days_min) : `${p.days_min} to ${p.days_max}`, unit: 'days', label: 'Mail time to us', key: true }] };
}

/** F22: what a business gets when it sells a batch (public settings). */
export function fleet(f: BlockFacts): VizSection {
  return { id: 'fleet', heading: 'Selling a batch', icon: 'fleet',
    paras: [`A company with ${f.site.bulk_min_devices} devices or more gets one quote, one collection and one statement that lists every device.`],
    stats: [{ value: String(f.site.bulk_min_devices), unit: 'devices', label: 'Batch minimum' }] };
}

/** F30: the scams used-phone sellers meet (our guide). */
export function scams(): VizSection {
  return { id: 'scams', heading: 'Scams to avoid', icon: 'shield',
    paras: ['Sell only through the quote you started. Be careful with any of these.'],
    table: { head: ['Warning sign', 'What to do'], rows: [['A buyer pays more than you asked, then wants the extra back', 'Refuse. It is an overpayment scam.'], ['Someone asks for a code sent to your phone', 'Never share it. We never ask for one.'], ['A link that is not on our own site', 'Do not open it. Start from our quote form.']] } };
}

/** The place cards for a place: the cited datasets the kit holds (census, climate, daylight). Hidden where a dataset is missing. */
export function placeCards(place: PlaceRef | null, nearby: PlaceRef[], ids: readonly string[]): { sections: VizSection[]; sources: Source[] } {
  if (!place) return { sections: [], sources: [] };
  return placeBoard(makeCtx(place, nearby), ids);
}
/** The kit blocks BuyBack uses (shared list A1, A2, A7, A9, A11, A26, A51). */
export const PLACE_IDS = ['people', 'age', 'income', 'languages', 'commute', 'climate', 'nearby'] as const;

/** A use-case page takes the cards its own reader needs, so the pages of one model do not repeat each other (almash REQ-112). */
const BY_USE: Record<string, readonly string[]> = { upgrading: ['before-you-send'], 'trade-for-cash': ['payout', 'scams'], 'office-clearout': ['fleet'], students: ['condition-guide'], estates: ['before-you-send', 'condition-guide'] };
/** All the cards of a sell page, in page order, and the sources to print under them. */
export function sellBoard(f: BlockFacts, place: PlaceRef | null, nearby: PlaceRef[], use: string | null = null): { sections: VizSection[]; sources: Source[] } {
  const mine = use ? BY_USE[use] : undefined; const common = ['offer-by-condition', 'price-history'];
  const own = [offerBars(f), priceHistory(f), inspection(f), payout(f), transit(f), prepare(), fleet(f), scams()].filter((s): s is VizSection => !!s && (!mine || common.includes(s.id) || mine.includes(s.id)));
  const loc = placeCards(place, nearby, PLACE_IDS);
  const sources: Source[] = [{ name: SRC_TABLE, url: '/devices' }, ...loc.sources];
  return { sections: [...own, ...loc.sections], sources };
}
