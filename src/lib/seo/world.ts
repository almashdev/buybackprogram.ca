// The places of the SEO grid (almash REQ-071): every country, region, city and neighbourhood of the shared world place set
// (@almash/kit/world-places: GeoNames CC BY 4.0, Canadian neighbourhoods also OpenStreetMap ODbL). Read once from the
// committed files, held in memory, found by slug. A page for a place is built when it is asked for; nothing is stored per page.
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';

export type PlaceKind = WorldPlace['feature'];
export interface Place {
  slug: string; name: string; kind: PlaceKind; cc: string; country: string; admin1: string; region: string;
  lat: number | null; lng: number | null; population: number | null; facts: boolean;
}

/** Countries the business buys from today. Every other place says it is coming soon. */
export const SERVED = new Set(['CA']);
export const served = (p: Place): boolean => SERVED.has(p.cc);

const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>; core: Place[]; coreSlugs: Set<string>;
  nearby(p: Place, n?: number): Place[]; children(p: Place, n?: number): Place[];
}
/** Canadian cities the grid serves, largest first. */
export const GRID_CITIES = 986;
let cache: PlaceIndex | null = null;

/** The index. `rows` is for tests; the site reads the committed files. */
export function placeIndex(rows?: WorldPlace[]): PlaceIndex {
  if (!rows && cache) return cache;
  // the owner, Dec 5: cities and neighbourhoods only in Canada; every other country has its states or provinces only
  // REQ-029 (Abbas Dec 6: "there's no point in having more than 1 billion pages per business", "do it strategically"): every country, the
  // Canadian provinces and the 986 largest Canadian cities by population (1,250 places). Smaller places and neighbourhoods answer not found.
  const every = rows ?? loadWorldPlaces(DIR).all();
  const cities = every.filter((r) => r.country === 'CA' && r.feature === 'city').sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || (a.slug < b.slug ? -1 : 1)).slice(0, GRID_CITIES);
  const src = rows ? every.filter((r) => r.country === 'CA' || r.feature === 'country' || r.feature === 'region') : [...every.filter((r) => r.feature === 'country' || (r.country === 'CA' && r.feature === 'region')), ...cities];
  const countryName = new Map<string, string>(); const regionName = new Map<string, string>();
  for (const r of src) { if (r.feature === 'country') countryName.set(r.country, r.name); else if (r.feature === 'region') regionName.set(`${r.country}:${r.admin1}`, r.name); }
  const all: Place[] = src.map((r) => ({
    slug: r.slug, name: r.name, kind: r.feature, cc: r.country, country: countryName.get(r.country) ?? r.country, admin1: r.admin1,
    region: r.feature === 'country' ? '' : regionName.get(`${r.country}:${r.admin1}`) ?? '', lat: r.lat, lng: r.lng, population: r.population,
    facts: r.lat !== null && r.lng !== null && r.population !== null
  }));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  // half-degree cells find the nearest places without scanning every row
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  const grid = new Map<string, Place[]>();
  for (const p of all) if ((p.kind === 'city' || p.kind === 'neighbourhood') && p.lat !== null && p.lng !== null) (grid.get(cell(p.lat, p.lng)) ?? grid.set(cell(p.lat, p.lng), []).get(cell(p.lat, p.lng))!).push(p);
  const byRegion = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'city') (byRegion.get(`${p.cc}:${p.admin1}`) ?? byRegion.set(`${p.cc}:${p.admin1}`, []).get(`${p.cc}:${p.admin1}`)!).push(p);
  for (const l of byRegion.values()) l.sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.slug.localeCompare(b.slug));
  const byCountry = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'region') (byCountry.get(p.cc) ?? byCountry.set(p.cc, []).get(p.cc)!).push(p);
  // the indexed core: Canada, its provinces and territories, and every Canadian city and neighbourhood that has a position and a population
  const core = all.filter((p) => served(p) && (p.kind === 'country' || p.kind === 'region' || p.facts));
  const idx: PlaceIndex = {
    all, bySlug, core, coreSlugs: new Set(core.map((p) => p.slug)),
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<[number, Place]> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p) found.push([(q.lat! - p.lat) ** 2 + ((q.lng! - p.lng) * Math.cos(p.lat * Math.PI / 180)) ** 2, q]);
      return found.sort((a, b) => a[0] - b[0] || a[1].slug.localeCompare(b[1].slug)).slice(0, n).map(([, q]) => q);
    },
    children(p, n = 12) { return p.kind === 'country' ? (byCountry.get(p.cc) ?? []).slice(0, n) : p.kind === 'region' ? (byRegion.get(`${p.cc}:${p.admin1}`) ?? []).slice(0, n) : []; }
  };
  if (!rows) cache = idx;
  return idx;
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.kind === 'country' ? p.name : p.kind === 'region' ? `${p.name}, ${p.country}` : `${p.name}, ${p.region || p.country}`);
