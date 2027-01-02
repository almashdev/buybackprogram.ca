// REQ-082: the buyers' pages, a separate tree: /buy, /buy/<model>[/<condition>][/in/<place>]. Nothing here links to or names
// the selling side; the sell pages never link here. Every page is offered to search (almash REQ-134) and
// stands in one sitemap file (`buyParts`): a model with none in stock says so, a place we do not deliver to yet says coming soon.
import { crossed, placeTitle, type PagePart } from '@almash/kit/seo';
import { placeIndex, type Place } from './world.ts';

export const GRADES = ['like-new', 'good', 'fair', 'broken'] as const;
export type Grade = (typeof GRADES)[number];
export interface BuyAddr { model: string; grade: Grade | null; place: string | null }
export interface StockItem { number: string; title: string; condition: string; storage: string | null; price_cents: number }

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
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
export const stockFor = <T extends StockItem>(modelName: string, items: readonly T[], grade: Grade | null = null, allNames: readonly string[] = []): T[] => {
  const longer = allNames.filter((n) => n.length > modelName.length && startsWithName(n, modelName));
  return items.filter((i) => startsWithName(i.title, modelName) && !longer.some((n) => startsWithName(i.title, n)) && (!grade || i.condition === grade));
};

/** The public address of a shop photo: open to anyone while its device is listed or reserved. */
export const shopPhoto = (origin: string, id: string): string => `${origin}/shop-photo/${id}`;
/** A list row's picture: the first photo among these devices. Nothing when none has one, so the row has no empty box. */
export const stockImage = (origin: string, items: readonly { photos: readonly string[] }[]): string | undefined => {
  const id = items.flatMap((i) => i.photos)[0];
  return id ? shopPhoto(origin, id) : undefined;
};

export interface Combo { model: string; grade: Grade | null }
/** Every address with stock today: each stocked model, and each stocked model with a grade. `models` maps slug to name. */
export function combos(models: ReadonlyMap<string, string>, items: readonly StockItem[]): Combo[] {
  const out: Combo[] = [];
  for (const [slug, name] of [...models].sort((a, b) => a[0].localeCompare(b[0]))) {
    const have = stockFor(name, items, null, [...models.values()]); if (!have.length) continue;
    out.push({ model: slug, grade: null });
    for (const g of GRADES) if (have.some((i) => i.condition === g)) out.push({ model: slug, grade: g });
  }
  return out;
}
/** The title of a buyers' page: one of its own for every page, 20 to 60 characters. `grade` is the label of the grade. */
export function buyWords(name: string, grade: string | null, place: Place | null): { core: string; heading: string; title: string } {
  const g = grade ? `, ${grade.toLowerCase()}` : '', short = name.replace(/^(Samsung|Google|Motorola) (?=\w)/, '').replace(/"/g, '').replace(' or ', '/').replace(/[()]/g, ''), brief = grade ? ` ${grade.toLowerCase().replace(/ or .*/, '')}` : '';
  const core = `Buy a used ${name}${g}`;
  return { core, heading: `${core}${place ? ` in ${place.name}` : ''}`, title: placeTitle([core, `Used ${name}${g}`, `Used ${short}${brief}`], place?.names ?? null, ': Graded and Tested') };
}
/** Every buyers' page, the strongest first. */
export function buyParts(models: readonly string[], idx = placeIndex()): PagePart[] {
  const grades = [null, ...GRADES], bases = models.flatMap((model) => grades.map((grade) => ({ model, grade })));
  return [{ name: 'models', count: bases.length, url: (i: number) => pathOf({ ...bases[i]!, place: null }) },
    crossed('places', { count: idx.all.length }, { count: bases.length }, (p, b) => pathOf({ ...bases[b]!, place: idx.all[p]!.slug }))].filter((x) => x.count > 0);
}
