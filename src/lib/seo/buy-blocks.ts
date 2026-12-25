// REQ-082 / SEO data section V: the data cards of a buyers' page. Same rule as the sell pages: every figure comes from a source
// we hold (the shop list, the grade checklists) or a cited place dataset; a card with no data is left out.
import type { VizSection } from '@almash/kit/seo-viz';
import { makeCtx, placeBoard, type PlaceRef, type Source } from '@almash/kit/place-data';
import type { StockItem } from './buy.ts';

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString('en-CA')}`;
export interface BuyFacts { name: string; stock: StockItem[]; gradeLabel: (id: string) => string; conditions: Array<{ id: string; label: string; summary: string; checklist: string[] }>; others: Array<{ href: string; label: string }> }

/** V2: what each device in stock costs, as bars (the shop list; shown only when something is in stock). */
export function stockBars(f: BuyFacts): VizSection | null {
  if (!f.stock.length) return null;
  const rows = [...f.stock].sort((a, b) => a.price_cents - b.price_cents).slice(0, 12);
  const cheapest = rows[0]!;
  return { id: 'in-stock', heading: 'In stock now', icon: 'tag',
    paras: [`${f.stock.length} ${f.stock.length === 1 ? 'device' : 'devices'} in stock. Each one is graded and tested before it is listed. Our shop list.`],
    chart: { caption: 'Price of each device in stock', bars: rows.map((i) => ({ label: `${f.gradeLabel(i.condition)}${i.storage ? `, ${i.storage}` : ''}`, value: i.price_cents, text: usd(i.price_cents) })) },
    stats: [{ value: String(f.stock.length), label: 'In stock', key: true }, { value: usd(cheapest.price_cents), label: 'Lowest price', key: true }] };
}
/** V1 and V3: our grade definitions for the grades this model is stocked in; every grade but broken when none is in stock. */
export function grades(f: BuyFacts): VizSection | null {
  const have = f.conditions.filter((c) => c.summary && (f.stock.length ? f.stock.some((i) => i.condition === c.id) : c.id !== 'broken'));
  if (!have.length) return null;
  return { id: 'grades', heading: f.name ? `${f.name}: what each grade means` : 'What each grade means', icon: 'check',
    paras: ['We grade every device against the same checklist, so a grade means the same on every listing.'],
    table: { head: ['Grade', 'What it means'], rows: have.map((c) => [c.label, [c.summary, ...c.checklist.slice(0, 2)].map((t) => t.replace(/\.?$/, '.')).join(' ')]) } };
}
/** V10: what to check before you buy a used phone (our guide; the same on every page). */
export function checklist(): VizSection {
  return { id: 'buyer-checklist', heading: 'Check before you buy', icon: 'shield',
    paras: ['Four checks protect you on any used phone, from us or anyone else.'],
    timeline: [{ when: '1', title: 'Check the IMEI', sub: 'Dial *#06# and look the number up for a loss or theft report' }, { when: '2', title: 'Check it is unlocked', sub: 'Ask whether it works with any carrier' }, { when: '3', title: 'Check the battery', sub: 'Ask for the battery health figure' }, { when: '4', title: 'Check what is in the box', sub: 'Charger, cable and case change the price' }] };
}
/** How a purchase goes, in the shop's own words. */
export function howItGoes(): VizSection {
  return { id: 'how', heading: 'How to buy one', icon: 'route', paras: ['Every device is inspected, wiped and IMEI checked before it is listed.'],
    timeline: [{ when: '1', title: 'Pick a device', sub: 'Each listing has its photos, grade and price' }, { when: '2', title: 'Ask to buy it', sub: 'Send your details from its page in the shop' }, { when: '3', title: 'A person confirms', sub: 'That it is yours, how you pay and how you get it' }] };
}
export const BUY_PLACE_IDS = ['people', 'income', 'commute', 'climate', 'nearby'] as const;
export function buyBoard(f: BuyFacts, place: PlaceRef | null, nearby: PlaceRef[]): { sections: VizSection[]; sources: Source[] } {
  const also: VizSection | null = f.others.length ? { id: 'also-in-stock', heading: 'Also in stock', icon: 'phone', paras: ['Other models in stock now.'], links: f.others.slice(0, 12) } : null;
  const own = [stockBars(f), grades(f), howItGoes(), checklist(), also].filter((s): s is VizSection => !!s);
  const loc = place ? placeBoard(makeCtx(place, nearby), BUY_PLACE_IDS) : { sections: [] as VizSection[], sources: [] as Source[] };
  return { sections: [...own, ...loc.sections], sources: [{ name: 'Our shop list', url: '/shop' }, ...loc.sources] };
}
