// The grid of SEO pages (almash REQ-071). A page address is
//   /<verb>/<model>[/<storage>/<condition>][/for/<use case>][/in/<place>]      verb: offer | trade-in | cash-for
//   /in/<place>                                                                 a place hub
// Nothing here is stored: the page is built from the price table, the use-case table and the place set when it is asked
// for, so the addressable count is arithmetic. Indexing (the long-tail gate, as CarmaCars REQ-667): only the `offer`
// verb, with a current price, in a place of the core (Canada, its provinces and every Canadian city or neighbourhood
// that has a position and a population), or the use-case page of a model, is indexable. Every other combination is
// served at once with `noindex, follow`.
import { placeIndex, type Place } from './world.ts';

export const VERBS = { offer: 'Sell my', 'trade-in': 'Trade in my', 'cash-for': 'Get cash for my' } as const;
export type Verb = keyof typeof VERBS;
export const isVerb = (s: string): s is Verb => s in VERBS;

export interface UseCase { slug: string; name: string; audience: string; plan: string; tips: string[]; business?: boolean }
export const USE_CASES: UseCase[] = [
  { slug: 'upgrading', name: 'Upgrading', audience: 'people upgrading to a new device', plan: 'You are replacing this device, so sell it before the new one arrives and put the money towards it.',
    tips: ['Get the quote before you buy the new device, so you know what the old one covers.', 'Keep the old device working until the new one is set up and your data is moved.', 'Sign out of your accounts and erase the device last; we wipe it again on arrival.'] },
  { slug: 'trade-for-cash', name: 'Trade for cash', audience: 'people who want cash instead of a store credit', plan: 'You want money in your account, not a credit that only works in one shop.',
    tips: ['Compare the cash offer with any trade-in credit before you decide.', 'Check the condition grade honestly: the offer holds when the device matches the grade.', 'The payout is sent to you by e-transfer once the device passes inspection.'] },
  { slug: 'office-clearout', name: 'Office clearout', audience: 'offices clearing out old devices', plan: 'A team is retiring a batch of devices and wants one quote, one collection and one payment.',
    tips: ['List every device with model, storage and condition so one quote covers the batch.', 'Remove devices from your company accounts and management tools before they leave.', 'Ask for a business quote when you have a batch: bulk sales have their own desk.'], business: true },
  { slug: 'students', name: 'Students', audience: 'students', plan: 'A student wants the most money back for a device that is no longer needed.',
    tips: ['Sell before the new term, when you know which device you will carry.', 'Back up coursework to your own account first.', 'A cracked or damaged device still has a price: pick the broken grade to see it.'] },
  { slug: 'estates', name: 'Estates', audience: 'families clearing an estate', plan: 'A family is clearing devices left behind and wants a simple, fair way to sell them.',
    tips: ['Check the device is not locked to an account you cannot open; locked devices are priced lower or declined.', 'Keep any boxes, chargers and receipts you find.', 'Take your time: a quote holds for the days shown on it.'] }
];
export const ucBySlug = (s: string): UseCase | null => USE_CASES.find((u) => u.slug === s) ?? null;

export interface Addr { verb: Verb; model: string; storage: string | null; condition: string | null; use: string | null; place: string | null }
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/; const STORAGE = /^[0-9]{1,4}(gb|tb)$/; const COND = /^(like-new|good|fair|broken)$/;
/** Read an address. Returns null for anything the grammar does not allow. Does not check that the model or place exist. */
export function parse(verb: string, parts: string[]): Addr | null {
  if (!isVerb(verb)) return null;
  const p = [...parts]; let place: string | null = null; let use: string | null = null;
  const inAt = p.lastIndexOf('in'); if (inAt >= 1 && inAt === p.length - 2) { place = p[inAt + 1]!; p.length = inAt; }
  const forAt = p.lastIndexOf('for'); if (forAt >= 1 && forAt === p.length - 2) { use = p[forAt + 1]!; p.length = forAt; }
  if (p.length !== 1 && p.length !== 3) return null;
  if (!place && !use) return null; // the base page is the /worth page
  const [model, storage = null, condition = null] = p;
  if (!SLUG.test(model!) || (storage !== null && (!STORAGE.test(storage) || !COND.test(condition!)))) return null;
  if ((place !== null && !SLUG.test(place)) || (use !== null && !ucBySlug(use))) return null;
  return { verb, model: model!, storage, condition, use, place };
}
export const pathOf = (a: Addr): string => `/${a.verb}/${a.model}${a.storage ? `/${a.storage}/${a.condition}` : ''}${a.use ? `/for/${a.use}` : ''}${a.place ? `/in/${a.place}` : ''}`;

/** "Sell my X in <Ontario place>" has one page: the grid's (/offer/<model>/in/<place>), which is in every core place of Canada, in
 *  the grid sitemap and in the page count. The older /sell/<model>/<place> of the same place answers a permanent redirect to it.
 *  Null where the grid has no page for the place (small townships): there the /sell page is the only one and stays, behind its own gate. */
export function sellTwin(path: string, idx = placeIndex()): string | null {
  const m = /^\/sell\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(path); const slug = `canada-ontario-${m?.[2]}`;
  return m && idx.coreSlugs.has(slug) ? `/offer/${m[1]}/in/${slug}` : null;
}

/** The pages that may be indexed: offer pages with a price, in a place of the core or for a use case. */
export const indexable = (a: Addr, priced: boolean, place: Place | null, idx = placeIndex()): boolean => a.verb === 'offer' && priced && (a.place ? !a.use && !!place && idx.coreSlugs.has(place.slug) : !!a.use);

// ---- counts and sitemap addresses -------------------------------------------------------------------------------
export const CORE_FILE = 50_000;
/** `bases` are the priced /worth paths: /worth/<model> and /worth/<model>/<storage>/<condition>. */
export const offerBases = (bases: readonly string[]): string[] => bases.map((b) => b.replace(/^\/worth\//, '/offer/'));
export const coreCount = (bases: readonly string[]): number => bases.length * placeIndex().core.length;
export const coreFiles = (bases: readonly string[]): number => Math.ceil(coreCount(bases) / CORE_FILE);
/** The i-th indexed address of the core: every offer base in every core place. */
export const coreUrl = (bases: readonly string[], i: number): string => `${offerBases(bases)[i % bases.length]}/in/${placeIndex().core[Math.floor(i / bases.length)]!.slug}`;
/** Use-case pages of each model (indexable without a place). */
export const casePaths = (models: readonly string[]): string[] => models.flatMap((m) => USE_CASES.map((u) => `/offer/${m}/for/${u.slug}`));
/** How many addresses the grammar can serve: verbs x bases x (1 + use cases) x (1 + places), less the base pages themselves. */
export function addressable(bases: readonly string[]): { bases: number; places: number; total: number; core: number } {
  const places = placeIndex().all.length; const v = Object.keys(VERBS).length; const u = USE_CASES.length;
  const total = v * bases.length * ((1 + u) * (1 + places) - 1) + places;
  return { bases: bases.length, places, total, core: coreCount(bases) };
}
