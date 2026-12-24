import '@almash/kit/seo-viz/viz.css';
import '@almash/kit/seo-viz/viz-standalone.css';
import './viz.css';
import type { VizLink, VizSection, VizStat } from '@almash/kit/seo-viz';
import { dollars, longDate } from '@/server/site';
import { payoutShort } from '@/features/home/content';
import type { PriceRow } from './data';

// REQ-081: the page data of the SEO families as sections of the kit's visual board (@almash/kit/seo-viz).
// Every figure comes from the same data the page's text uses; a missing fact drops its tile.
/** "Dec 6, 2026": the short form keeps the tile on one line at 375px; the full date stays in the text. */
const shortDate = (d: string) => longDate(d).replace(/^([A-Z][a-z]{2})[a-z]+/, '$1');
const nonEmpty = <T,>(x: T | null | undefined | false): x is T => !!x;

export interface PriceIn {
  name: string; an: string; prices: PriceRow[]; storages: string[]; conds: Array<{ id: string; label: string }>;
  one: PriceRow | null; low: number | null; top: number | null; updated: string | null;
  history?: { changes: number; min_cents: number | null; max_cents: number | null } | null;
  paras: string[]; links?: VizLink[];
}
export function priceSection(i: PriceIn): VizSection {
  const key = (s: VizStat) => ({ ...s, key: true });
  const stats: VizStat[] = [
    i.top ? key({ value: dollars(i.top), label: 'Top offer', icon: 'dollar' }) : null,
    i.low ? key({ value: dollars(i.low), label: 'Lowest offer', icon: 'tag' }) : null,
    i.one ? key({ value: dollars(i.one.price_cents), label: `${i.one.storage}, ${i.one.label}`, icon: 'phone' }) : null,
    i.prices.length ? key({ value: String(i.prices.length), label: 'Prices in the table', icon: 'box' }) : null,
    i.updated ? key({ value: shortDate(i.updated), label: 'Price table last set', icon: 'calendar' }) : null,
    i.history && i.history.changes > i.prices.length && i.history.min_cents !== null && i.history.max_cents !== null ? key({ value: `${dollars(i.history.min_cents)} to ${dollars(i.history.max_cents)}`, label: 'Offer range, last 90 days', icon: 'chart' }) : null,
  ].filter(nonEmpty);
  const bars = i.storages.map((st) => ({ st, v: Math.max(0, ...i.prices.filter((p) => p.storage === st).map((p) => p.price_cents)) })).filter((b) => b.v > 0);
  return {
    id: 'prices', heading: `What we pay for ${i.an} ${i.name}`, icon: 'dollar', paras: i.paras, stats,
    chart: bars.length >= 2 ? { caption: 'Top offer by storage', bars: bars.map((b) => ({ label: b.st, value: b.v, text: dollars(b.v) })) } : undefined,
    table: i.prices.length ? { head: ['Storage', ...i.conds.map((c) => c.label)], rows: i.storages.map((st) => [st, ...i.conds.map((c) => { const p = i.prices.find((x) => x.storage === st && x.condition === c.id); return p ? dollars(p.price_cents) : 'Ask us'; })]) } : undefined,
    links: i.links,
  };
}

export interface PlaceIn { heading: string; paras: string[]; population?: number | null; place: string; daysMin?: number; daysMax?: number; estimate?: boolean; payout?: string; sellers?: number; links?: VizLink[]; served: boolean }
export function placeSection(i: PlaceIn): VizSection {
  const paid = i.payout ? payoutShort(i.payout) : null;
  const stats: VizStat[] = [
    i.population ? { value: i.population.toLocaleString('en-CA'), label: `People in ${i.place}`, icon: 'users' } : null,
    i.served && i.daysMin !== undefined && i.daysMax !== undefined ? { value: `${i.daysMin} to ${i.daysMax}`, unit: 'business days', label: `Parcel from ${i.place}${i.estimate ? ' (estimate)' : ''}`, icon: 'truck', key: true } : null,
    i.served && paid ? { value: paid, label: 'Payout', icon: 'clock', key: true } : null,
    i.sellers && i.sellers >= 3 ? { value: String(i.sellers), label: `Sellers paid from ${i.place}, last 12 months`, icon: 'check' } : null,
    i.served ? null : { value: 'Coming soon', label: `Buying from ${i.place}`, icon: 'globe' },
  ].filter(nonEmpty);
  return { id: 'place', heading: i.heading, icon: 'pin', paras: i.paras, stats, links: i.links };
}

export const linksSection = (id: string, heading: string, links: VizLink[], icon = 'route'): VizSection | null => (links.length ? { id, heading, icon, paras: [], links } : null);

export const modelTable = (models: Array<{ slug: string; name: string; top_cents: number }>) => ({ head: ['Model', 'Top offer'], rows: models.map((m) => [m.name, `up to ${dollars(m.top_cents)}`]) });
export const modelChart = (models: Array<{ name: string; top_cents: number }>) => ({ caption: 'Top offer by model', bars: models.map((m) => ({ label: m.name, value: m.top_cents, text: `up to ${dollars(m.top_cents)}` })) });
