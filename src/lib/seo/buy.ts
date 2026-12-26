// REQ-082: the buyers' pages, a separate tree: /buy, /buy/<model>[/<condition>][/in/<place>]. Nothing here links to or names
// the selling side; the sell pages never link here. A page is indexable only when the model (and the grade, if the address has
// one) is in stock in the shop right now, and the place, if any, is in the core. Everything else is served with noindex, follow.
import { placeIndex, type Place } from './world.ts';

export const GRADES = ['like-new', 'good', 'fair', 'broken'] as const;
export type Grade = (typeof GRADES)[number];
export interface BuyAddr { model: string; grade: Grade | null; place: string | null }
export interface StockItem { number: string; title: string; condition: string; storage: string | null; price_cents: number }

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
/** Read an address (the parts after /buy). null for anything the grammar does not allow. Model and place existence are not checked here. */
export function parse(parts: string[]): BuyAddr | null {
  const p = [...parts]; let place: string | null = null;
  const at = p.lastIndexOf('in'); if (at >= 1 && at === p.length - 2) { place = p[at + 1]!; p.length = at; }
  if (p.length < 1 || p.length > 2) return null;
  const [model, grade = null] = p;
  if (!SLUG.test(model!) || (grade !== null && !(GRADES as readonly string[]).includes(grade)) || (place !== null && !SLUG.test(place))) return null;
  return { model: model!, grade: grade as Grade | null, place };
}
export const pathOf = (a: BuyAddr): string => `/buy/${a.model}${a.grade ? `/${a.grade}` : ''}${a.place ? `/in/${a.place}` : ''}`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const startsWithName = (title: string, name: string) => (norm(title) + ' ').startsWith(norm(name) + ' ');
/** The devices in stock for a model: the shop title starts with the model name, and no longer model name (iPhone 13 Pro for iPhone 13) fits it better. */
export const stockFor = (modelName: string, items: readonly StockItem[], grade: Grade | null = null, allNames: readonly string[] = []): StockItem[] => {
  const longer = allNames.filter((n) => n.length > modelName.length && startsWithName(n, modelName));
  return items.filter((i) => startsWithName(i.title, modelName) && !longer.some((n) => startsWithName(i.title, n)) && (!grade || i.condition === grade));
};

/** An address may be indexed when it has stock, and a place, if present, is in the core and has at least one local data card. */
export const indexable = (a: BuyAddr, inStock: boolean, place: Place | null, hasLocal: boolean, idx = placeIndex()): boolean => inStock && (!a.place || (!!place && hasLocal && idx.coreSlugs.has(place.slug)));

// ---- sitemap addresses: stocked model and grade, in every core place -------------------------------------------
export const CORE_FILE = 50_000;
export interface Combo { model: string; grade: Grade | null }
/** Every stocked base address: each stocked model, and each stocked model with a grade. `models` maps slug to name. */
export function combos(models: ReadonlyMap<string, string>, items: readonly StockItem[]): Combo[] {
  const out: Combo[] = [];
  for (const [slug, name] of [...models].sort((a, b) => a[0].localeCompare(b[0]))) {
    const have = stockFor(name, items, null, [...models.values()]); if (!have.length) continue;
    out.push({ model: slug, grade: null });
    for (const g of GRADES) if (have.some((i) => i.condition === g)) out.push({ model: slug, grade: g });
  }
  return out;
}
export const comboPath = (c: Combo): string => pathOf({ ...c, place: null });
/** The places a buyers' page may be indexed in: core places the kit holds a cited dataset for (a place page with no local card would repeat the base page). */
export const localPlaces = (has: (slug: string) => boolean, idx = placeIndex()): Place[] => idx.core.filter((p) => has(p.slug));
export const coreCount = (cs: readonly Combo[], places: readonly Place[]): number => cs.length * places.length;
export const coreFiles = (cs: readonly Combo[], places: readonly Place[]): number => Math.ceil(coreCount(cs, places) / CORE_FILE);
export const coreUrl = (cs: readonly Combo[], places: readonly Place[], i: number): string => pathOf({ ...cs[i % cs.length]!, place: places[Math.floor(i / cs.length)]!.slug });
/** The addresses the grammar can serve: models x (1 + grades) x (1 + places). */
export const addressable = (modelCount: number): number => modelCount * (1 + GRADES.length) * (1 + placeIndex().all.length);
