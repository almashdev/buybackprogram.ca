// The places of the SEO grid (almash REQ-071): every country, region, city and neighbourhood of the shared world place set
// (@almash/kit/world-places: GeoNames CC BY 4.0, Canadian neighbourhoods also OpenStreetMap ODbL). Read once from the
// committed files, held in memory, found by slug. A page for a place is built when it is asked for; nothing is stored per page.
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';
import { onePerTown, placeNames } from '@almash/kit/seo';

export type PlaceKind = WorldPlace['feature'];
export interface Place {
  slug: string; name: string; kind: PlaceKind; cc: string; country: string; admin1: string; region: string;
  lat: number | null; lng: number | null; population: number | null;
  /** what a title may call it, the fullest first: no other place shares one of these names */
  names: string[];
}

/** Countries the business buys from today. Every other place says it is coming soon. */
export const SERVED = new Set(['CA']);
export const served = (p: Place): boolean => SERVED.has(p.cc);

export const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
export interface PlaceIndex {
  /** where we buy first, the largest first: Canada, its provinces, its cities, then the places that are coming soon */
  all: Place[]; bySlug: Map<string, Place>;
  nearby(p: Place, n?: number): Place[]; children(p: Place, n?: number): Place[];
  /** the nearest Canadian neighbourhoods that have no page of their own (no census population): their names stay on the page (REQ-029, folded in) */
  around(p: Place, n?: number): Array<{ name: string; km: number }>;
}
let cache: PlaceIndex | null = null;
let twins = new Map<string, string>();
/** A town the place set lists twice is one place here: the address of its second entry moves to the first. */
export const sameTown = (slug: string): string | null => { placeIndex(); return twins.get(slug) ?? null; };

/** The index. `rows` is for tests; the site reads the committed files. */
export function placeIndex(rows?: WorldPlace[]): PlaceIndex {
  if (!rows && cache) return cache;
  // the owner, Dec 5: cities and neighbourhoods only in Canada; every other country has its states or provinces only
  // REQ-029 (owner Dec 6 08:14: "I think 1 billion pages is too little. Let's keep it at 5 billion pages"): every country, every state or province (coming soon outside Canada) and every Canadian
  // city. Neighbourhoods are listed on their city's page, not served. Foreign cities and neighbourhoods answer not found.
  const every = rows ?? loadWorldPlaces(DIR).all();
  const kept = rows ? every.filter((r) => r.country === 'CA' || r.feature === 'country' || r.feature === 'region') : every.filter((r) => r.feature === 'country' || r.feature === 'region' || (r.country === 'CA' && r.feature === 'city'));
  const { places: src, twins: second } = onePerTown(kept); if (!rows) twins = second;
  const names = placeNames(src);
  const unserved = rows ? [] : every.filter((r) => r.country === 'CA' && r.feature === 'neighbourhood' && r.lat !== null && r.lng !== null);
  const countryName = new Map<string, string>(); const regionName = new Map<string, string>();
  for (const r of src) { if (r.feature === 'country') countryName.set(r.country, r.name); else if (r.feature === 'region') regionName.set(`${r.country}:${r.admin1}`, r.name); }
  const all: Place[] = src.map((r) => ({
    slug: r.slug, name: r.name, kind: r.feature, cc: r.country, country: countryName.get(r.country) ?? r.country, admin1: r.admin1,
    region: r.feature === 'country' ? '' : regionName.get(`${r.country}:${r.admin1}`) ?? '', lat: r.lat, lng: r.lng, population: r.population, names: names.get(r.slug)!
  }));
  const step = (p: Place) => (served(p) ? 0 : 3) + (p.kind === 'country' ? 0 : p.kind === 'region' ? 1 : 2);
  all.sort((a, b) => step(a) - step(b) || (b.population ?? 0) - (a.population ?? 0) || (a.slug < b.slug ? -1 : 1));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  // half-degree cells find the nearest places without scanning every row
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  const grid = new Map<string, Place[]>();
  for (const p of all) if ((p.kind === 'city' || p.kind === 'neighbourhood') && p.lat !== null && p.lng !== null) (grid.get(cell(p.lat, p.lng)) ?? grid.set(cell(p.lat, p.lng), []).get(cell(p.lat, p.lng))!).push(p);
  const extra = new Map<string, WorldPlace[]>(); for (const q of unserved) { const k = cell(q.lat!, q.lng!); (extra.get(k) ?? extra.set(k, []).get(k)!).push(q); }
  const kmBetween = (a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) => { const r = Math.PI / 180; const h = Math.sin(((b.lat! - a.lat!) * r) / 2) ** 2 + Math.cos(a.lat! * r) * Math.cos(b.lat! * r) * Math.sin(((b.lng! - a.lng!) * r) / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const byRegion = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'city') (byRegion.get(`${p.cc}:${p.admin1}`) ?? byRegion.set(`${p.cc}:${p.admin1}`, []).get(`${p.cc}:${p.admin1}`)!).push(p);
  for (const l of byRegion.values()) l.sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.slug.localeCompare(b.slug));
  const byCountry = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'region') (byCountry.get(p.cc) ?? byCountry.set(p.cc, []).get(p.cc)!).push(p);
  const idx: PlaceIndex = {
    all, bySlug,
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<[number, Place]> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p) found.push([(q.lat! - p.lat) ** 2 + ((q.lng! - p.lng) * Math.cos(p.lat * Math.PI / 180)) ** 2, q]);
      return found.sort((a, b) => a[0] - b[0] || a[1].slug.localeCompare(b[1].slug)).slice(0, n).map(([, q]) => q);
    },
    around(p, n = 12) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ name: string; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of extra.get(`${cy + dy},${cx + dx}`) ?? []) found.push({ name: q.name, km: kmBetween(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.name < b.name ? -1 : 1)).slice(0, n);
    },
    children(p, n = 12) { return p.kind === 'country' ? (byCountry.get(p.cc) ?? []).slice(0, n) : p.kind === 'region' ? (byRegion.get(`${p.cc}:${p.admin1}`) ?? []).slice(0, n) : []; }
  };
  if (!rows) cache = idx;
  return idx;
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.kind === 'country' ? p.name : p.kind === 'region' ? `${p.name}, ${p.country}` : `${p.name}, ${p.region || p.country}`);
