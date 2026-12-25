import 'server-only';
import { places } from '@almash/kit/places';
import { rpc } from '@/server/db';

export interface PriceRow { storage: string; condition: string; label: string; price_cents: number; set_on: string }
export interface SeoPage {
  status: 'ok' | 'not_found' | 'redirect'; to?: string; index: boolean; reasons: string[]; facts: number;
  model: { slug: string; name: string; brand: string | null; intro?: string | null; type: string; type_name: string; synonyms: string[] } | null;
  prices: PriceRow[]; updated_on: string | null; one_price_cents: number | null; top_price_cents: number | null; low_price_cents: number | null;
  history: { changes: number; min_cents: number | null; max_cents: number | null } | null;
  place: { slug: string; name: string; province: string; area: string; tier: 'single' | 'lower' | 'upper'; population: number | null; days_min: number; days_max: number; carrier_confirmed: boolean; sellers_paid?: number } | null;
  related: Array<{ slug: string; name: string }>; places: Array<{ slug: string; name: string }>;
}
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** One database read per programmatic page. A malformed address never reaches the database. */
/** The /sell-<type>/<place> address part of a world place: those pages exist for Ontario's municipalities only, under the short name. */
export const typePlace = (world: string): string | null => { const s = world.startsWith('canada-ontario-') ? world.slice('canada-ontario-'.length) : ''; return s && places.bySlug(s) ? s : null; };
export async function seoPage(family: 'worth' | 'sell' | 'business', term: string | null, place: string | null, storage: string | null = null, condition: string | null = null): Promise<SeoPage> {
  const nf = { status: 'not_found' } as SeoPage;
  if ((term !== null && !SLUG.test(term)) || (place !== null && !SLUG.test(place))) return nf;
  // a place the province does not list (kit places, all 444 Ontario municipalities) never reaches the database
  if (place !== null && !places.bySlug(place)) return nf;
  if (storage !== null && (!/^[0-9]{1,4}(gb|tb)$/.test(storage) || !/^(like-new|good|fair|broken)$/.test(condition ?? ''))) return nf;
  return rpc<SeoPage>('seo_page', { p_family: family, p_term: term, p_place: place, p_storage: storage, p_condition: condition });
}

export interface ModelTop { slug: string; name: string; top_cents: number }
export interface PlaceFacts { slug: string; name: string; province: string; days_min: number; days_max: number; carrier_confirmed: boolean }
export interface TypePageData { status: 'ok' | 'not_found'; index: boolean; reasons: string[]; type: { id: string; name: string; plural: string }; models: ModelTop[]; place: PlaceFacts; related: Array<{ slug: string; name: string }>; types: Array<{ id: string; plural: string }> }
export interface IndustryPageData { status: 'ok' | 'not_found'; index: boolean; reasons: string[]; type: { id: string; name: string; plural: string }; industry: { slug: string; name: string; plural: string; intro: string; uses: string; faq: Array<{ q: string; a: string }> };
  models: ModelTop[]; related: Array<{ slug: string; name: string; type: string }>; other_types: Array<{ id: string; plural: string }>; place: PlaceFacts | null }
export const TYPES = ['iphone', 'ipad', 'macbook', 'samsung-galaxy', 'google-pixel', 'other-android'] as const;
/** BB4: one device type in one place. */
export async function typePage(type: string, place: string): Promise<TypePageData> {
  if (!(TYPES as readonly string[]).includes(type) || !SLUG.test(place) || !places.bySlug(place)) return { status: 'not_found' } as TypePageData;
  return rpc<TypePageData>('seo_type_page', { p_type: type, p_place: place });
}
/** BB5: one device type for one industry, nationally or in one place. */
export async function industryPage(type: string, industry: string, place: string | null): Promise<IndustryPageData> {
  if (!(TYPES as readonly string[]).includes(type) || !SLUG.test(industry) || (place !== null && (!SLUG.test(place) || !places.bySlug(place)))) return { status: 'not_found' } as IndustryPageData;
  return rpc<IndustryPageData>('seo_industry_page', { p_type: type, p_industry: industry, p_place: place });
}
export interface Industry { slug: string; name: string; plural: string; uses: string; types: Array<{ id: string; plural: string }> }
export const industries = (): Promise<Industry[]> => rpc<Industry[]>('industries_public').catch(() => []);
/** What we hold about selling from an Ontario place (mail days, sellers paid there), for the grid page that stands for /sell/<model>/<place>. */
export async function localFacts(model: string, world: string): Promise<SeoPage['place']> {
  const p = typePlace(world); if (!p) return null;
  return seoPage('sell', model, p).then((d) => (d.status === 'ok' ? d.place : null)).catch(() => null);
}
