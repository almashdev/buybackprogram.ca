import 'server-only';
import { exactFirst } from '@/features/search/items';
import { publicRead, rpc } from './db';

export interface HowtoItem { slug: string; title: string; summary: string; family: string; minutes: number; updated_on: string }
export interface Howto extends HowtoItem { body_md: string; index: boolean; others: Array<{ slug: string; title: string }>; models: Array<{ slug: string; name: string }> }
export const howtos = (): Promise<HowtoItem[]> => publicRead('howtos', () => rpc<HowtoItem[]>('howto_public', { p_slug: null })).catch(() => []);
export const howto = (slug: string): Promise<Howto | null> => (/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug) ? publicRead(`howto:${slug}`, () => rpc<Howto | null>('howto_public', { p_slug: slug })).catch(() => null) : Promise.resolve(null));

export interface Compare { status: 'ok' | 'not_found'; index: boolean; channel: 'trade-in' | 'private-sale'; model: { slug: string; name: string; brand: string | null; type: string };
  prices: Array<{ storage: string; condition: string; label: string; price_cents: number }>; top_cents: number | null; low_cents: number | null; updated_on: string | null;
  quote_valid_days: number; return_days: number; payout_time: string; payout_methods: string; related: Array<{ slug: string; name: string }> }
export const comparePage = (channel: string, model: string): Promise<Compare | null> => (/^[a-z0-9-]{2,80}$/.test(model) ? rpc<Compare>('seo_compare_page', { p_channel: channel, p_model: model }).catch(() => null) : Promise.resolve(null));
/** What the search page and the app's search show. */
export const siteSearch = (q: string): Promise<Array<{ title: string; path: string; kind: string; note: string }>> => (q.trim().length >= 2 ? rpc<Array<{ title: string; path: string; kind: string; note: string }>>('site_search', { p_q: q.slice(0, 80) }).then((r) => exactFirst(r, q)).catch(() => []) : Promise.resolve([]));
