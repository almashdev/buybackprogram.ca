// The grid of SEO pages (almash REQ-071). A page address is
//   /offer/<model>[/<storage>/<condition>][/for/<use case>][/in/<place>]
//   /in/<place>                                                             a place hub
// Nothing here is stored: the page is built from the price table, the use-case table and the place set when it is asked for.
// Every page is offered to search (almash REQ-134): it says index and stands in one sitemap file (`gridParts`), also with no price
// today ("ask us") or in a place we do not buy from yet ("coming soon"). /trade-in and /cash-for were other ways to say the same
// page: they move to /offer (`moved`), and the page says those words itself.
import { crossed, placeTitle, type PagePart } from '@almash/kit/seo';
import { placeIndex, sameTown, type Place } from './world.ts';

export const VERBS = ['offer', 'trade-in', 'cash-for'] as const;
export type Verb = (typeof VERBS)[number];
export const isVerb = (s: string): s is Verb => (VERBS as readonly string[]).includes(s);

export interface UseCase { slug: string; name: string; /** how it reads after "Sell my iPhone 13", and in one word */ phrase: string; tag: string; audience: string; plan: string; tips: string[]; business?: boolean }
export const USE_CASES: UseCase[] = [
  { slug: 'upgrading', name: 'Upgrading', phrase: 'to upgrade', tag: 'upgrade', audience: 'people upgrading to a new device', plan: 'You are replacing this device, so sell it before the new one arrives and put the money towards it.',
    tips: ['Get the quote before you buy the new device, so you know what the old one covers.', 'Keep the old device working until the new one is set up and your data is moved.', 'Sign out of your accounts and erase the device last; we wipe it again on arrival.'] },
  { slug: 'trade-for-cash', name: 'Trade for cash', phrase: 'for cash', tag: 'cash', audience: 'people who want cash instead of a store credit', plan: 'You want money in your account, not a credit that only works in one shop.',
    tips: ['Compare the cash offer with any trade-in credit before you decide.', 'Check the condition grade honestly: the offer holds when the device matches the grade.', 'The payout is sent to you by e-transfer once the device passes inspection.'] },
  { slug: 'office-clearout', name: 'Office clearout', phrase: 'from an office', tag: 'office', audience: 'offices clearing out old devices', plan: 'A team is retiring a batch of devices and wants one quote, one collection and one payment.',
    tips: ['List every device with model, storage and condition so one quote covers the batch.', 'Remove devices from your company accounts and management tools before they leave.', 'Ask for a business quote when you have a batch: bulk sales have their own desk.'], business: true },
  { slug: 'students', name: 'Students', phrase: 'as a student', tag: 'student', audience: 'students', plan: 'A student wants the most money back for a device that is no longer needed.',
    tips: ['Sell before the new term, when you know which device you will carry.', 'Back up coursework to your own account first.', 'A cracked or damaged device still has a price: pick the broken grade to see it.'] },
  { slug: 'estates', name: 'Estates', phrase: 'from an estate', tag: 'estate', audience: 'families clearing an estate', plan: 'A family is clearing devices left behind and wants a simple, fair way to sell them.',
    tips: ['Check the device is not locked to an account you cannot open; locked devices are priced lower or declined.', 'Keep any boxes, chargers and receipts you find.', 'Take your time: a quote holds for the days shown on it.'] }
];
export const ucBySlug = (s: string): UseCase | null => USE_CASES.find((u) => u.slug === s) ?? null;

export interface Addr { verb: Verb; model: string; storage: string | null; condition: string | null; use: string | null; place: string | null }
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/; const STORAGE = /^[0-9]{1,4}(gb|tb)$/; const COND = /^(like-new|good|fair|broken)$/;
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

/** The page this address moves to, or null when it is a page's own address. */
export const moved = (a: Addr): string | null => (a.verb === 'offer' ? null : pathOf({ ...a, verb: 'offer' }));

/** "Sell my X in <Ontario place>" has one page: the grid's (/offer/<model>/in/<place>). The older /sell/<model>/<place> of the same
 *  place answers a permanent redirect to it. Null where the grid has no page for the place (small townships): there the /sell page is
 *  the only one and stays. */
export function sellTwin(path: string, idx = placeIndex()): string | null {
  const m = /^\/sell\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(path); if (!m) return null;
  const slug = `canada-ontario-${m[2]}`, to = idx.bySlug.has(slug) ? slug : sameTown(slug);
  return to ? `/offer/${m[1]}/in/${to}` : null;
}

// ---- titles ---------------------------------------------------------------------------------------------------------
/** The model without the brand people leave out: "Galaxy S25 Ultra", "Pixel 10 Pro", "MacBook Pro 14 M5 Pro/Max". */
export const shortModel = (name: string): string => name.replace(/^(Samsung|Google|Motorola) (?=\w)/, '').replace(/"/g, '').replace(' or ', '/').replace(/[()]/g, '');
const COND_TITLE: Record<string, string> = { 'like-new': 'Like New', good: 'Good', fair: 'Fair', broken: 'Broken' };
/** The storage and condition of an address as a title says them: "128GB Like New". */
export const specTitle = (storage: string | null, condition: string | null): string => (storage ? ` ${storage.toUpperCase()} ${COND_TITLE[condition ?? ''] ?? ''}`.trimEnd() : '');
/** The heading of a grid page and its title: one of its own for every page, 20 to 60 characters. */
export function words(a: Addr, name: string, place: Place | null): { core: string; heading: string; title: string } {
  const spec = specTitle(a.storage, a.condition), use = a.use ? ucBySlug(a.use) : null, short = shortModel(name);
  const core = `Sell my ${name}${spec}${use ? ` ${use.phrase}` : ''}`;
  const cores = [core, `Sell ${short}${spec}${use ? ` ${use.phrase}` : ''}`, `${short}${spec}${use ? `, ${use.tag}` : ''}`, `${short.replace('MacBook', 'Mac')}${spec}${use ? ` ${use.tag}` : ''}`];
  return { core, heading: `${core}${place ? ` in ${place.name}` : ''}`, title: placeTitle(cores, place?.names ?? null, ': What We Pay Today') };
}
/** The names of an Ontario place outside the place set. */
export const ontario = (p: { slug: string; name: string }): string[] => { const n = p.slug.endsWith('-township') ? `${p.name} Township` : p.name; return [`${n}, Ontario`, `${n}, ON`, n]; };

// ---- the sitemaps ---------------------------------------------------------------------------------------------------
/** app.seo_lists(): the models with the storages and conditions that have a page, and what the Ontario page families cross. */
export interface Lists { models: Array<{ slug: string; specs: string[] }>; /** the models of the pages that cross a model with a small town, which have a switch of their own */ sell_models: string[]; places: string[]; sell: string[]; business: string[]; types: string[]; industries: string[] }
/** Every page the price table can answer: a model, and a model with a storage and a condition. */
export const basesOf = (l: Pick<Lists, 'models'>): string[] => l.models.flatMap((m) => [m.slug, ...m.specs.map((s) => `${m.slug}/${s}`)]);
/** Every grid page, the strongest first. The models and the pages of a device type are in /sitemap.xml. */
export function gridParts(l: Lists, idx = placeIndex()): PagePart[] {
  const n = (count: number) => ({ count }), all = idx.all, bases = basesOf(l), specs = bases.filter((b) => b.includes('/')), uses = USE_CASES.length;
  const towns = l.sell.filter((p) => !sellTwin(`/sell/x/${p}`, idx));
  const parts: PagePart[] = [
    { name: 'places', count: all.length, url: (i) => `/in/${all[i]!.slug}` },
    { name: 'prices', count: specs.length, url: (i) => `/worth/${specs[i]}` },
    crossed('uses', n(bases.length), n(uses), (b, u) => `/offer/${bases[b]}/for/${USE_CASES[u]!.slug}`),
    crossed('types', n(l.places.length), n(l.types.length), (p, t) => `/sell-${l.types[t]}/${l.places[p]}`),
    { name: 'business', count: l.business.length, url: (i) => `/business/${l.business[i]}` },
    crossed('towns', n(towns.length), n(l.sell_models.length), (p, m) => `/sell/${l.sell_models[m]}/${towns[p]}`),
    crossed('industries', n(l.places.length), n(l.industries.length), (p, i) => `/business/${l.industries[i]}/${l.places[p]}`),
    crossed('core', n(all.length), n(bases.length), (p, b) => `/offer/${bases[b]}/in/${all[p]!.slug}`),
    crossed('plans', n(all.length), n(bases.length * uses), (p, i) => `/offer/${bases[Math.floor(i / uses)]}/for/${USE_CASES[i % uses]!.slug}/in/${all[p]!.slug}`)
  ];
  return parts.filter((x) => x.count > 0);
}
