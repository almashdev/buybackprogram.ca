import 'server-only';
import { places } from '@almash/kit/places';
import { rpc } from '@/server/db';

export interface PriceRow { storage: string; condition: string; label: string; price_cents: number; set_on: string }
export interface SeoPage {
  status: 'ok' | 'not_found' | 'redirect'; to?: string; index: boolean; reasons: string[]; facts: number;
  model: { slug: string; name: string; brand: string | null; type: string; type_name: string; synonyms: string[] } | null;
  prices: PriceRow[]; updated_on: string | null; one_price_cents: number | null; top_price_cents: number | null; low_price_cents: number | null;
  history: { changes: number; min_cents: number | null; max_cents: number | null } | null;
  place: { slug: string; name: string; province: string; area: string; tier: 'single' | 'lower' | 'upper'; population: number | null; days_min: number; days_max: number; carrier_confirmed: boolean; sellers_paid?: number } | null;
  related: Array<{ slug: string; name: string }>; places: Array<{ slug: string; name: string }>;
}
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** One database read per programmatic page. A malformed address never reaches the database. */
export async function seoPage(family: 'worth' | 'sell' | 'business', term: string | null, place: string | null, storage: string | null = null, condition: string | null = null): Promise<SeoPage> {
  const nf = { status: 'not_found' } as SeoPage;
  if ((term !== null && !SLUG.test(term)) || (place !== null && !SLUG.test(place))) return nf;
  // a place the province does not list (kit places, all 444 Ontario municipalities) never reaches the database
  if (place !== null && !places.bySlug(place)) return nf;
  if (storage !== null && (!/^[0-9]{1,4}(gb|tb)$/.test(storage) || !/^(like-new|good|fair|broken)$/.test(condition ?? ''))) return nf;
  return rpc<SeoPage>('seo_page', { p_family: family, p_term: term, p_place: place, p_storage: storage, p_condition: condition });
}
