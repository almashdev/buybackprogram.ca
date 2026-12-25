import 'server-only';
import { publicRead, rpc } from './db';

export interface SiteFacts {
  site_name: string; site_email: string; site_phone: string; site_whatsapp: string; site_area: string; company_address: string;
  reply_time_text: string; payout_time_text: string; payout_methods_text: string; stats_devices_bought: number; stats_sellers_paid: number;
  dropoff_enabled: boolean; dropoff_area_text: string; quote_valid_days: number; bulk_threshold: number; careers_apply_url: string;
  bulk_min_devices: number; bulk_pickup_min_devices: number; phone_box_on: boolean; lang_fr_on: boolean; events_on: boolean; site_call_on: boolean;
}
export interface CatalogueModel { slug: string; name: string; /** sizes with a current price */ storages: string[]; /** sizes it is sold in, on file */ sizes?: string[]; top_cents?: number | null }
export interface CatalogueType { id: string; name: string; plural: string; models: CatalogueModel[] }
export interface Condition { id: string; label: string; summary: string; checklist: string[] }
export interface Catalogue { types: CatalogueType[]; conditions: Condition[]; bulk_threshold: number; quote_valid_days: number }

const FALLBACK: SiteFacts = { site_name: 'BuyBack Program', site_email: '', site_phone: '', site_whatsapp: '', site_area: '', company_address: '', reply_time_text: 'soon', payout_time_text: '', payout_methods_text: '',
  stats_devices_bought: 0, stats_sellers_paid: 0, dropoff_enabled: false, dropoff_area_text: '', quote_valid_days: 7, bulk_threshold: 10, careers_apply_url: '', bulk_min_devices: 10, bulk_pickup_min_devices: 25, phone_box_on: false, lang_fr_on: false, events_on: false, site_call_on: false };

/** Site facts (public settings). Cached; the page still renders from the fallback if the database has never answered. */
export const siteFacts = (): Promise<SiteFacts> => publicRead('site', async () => ({ ...FALLBACK, ...(await rpc<Partial<SiteFacts>>('public_site')) })).catch(() => FALLBACK);
/** Throws when there is no last good copy (the sitemap must not be a shorter list, REQ-148); pages use catalogue(). */
export const catalogueRead = (): Promise<Catalogue> => publicRead('catalogue', () => rpc<Catalogue>('catalogue'));
export const catalogue = (): Promise<Catalogue> => catalogueRead().catch(() => ({ types: [], conditions: [], bulk_threshold: 10, quote_valid_days: 7 }));

export const dollars = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `$${Math.round(cents / 100).toLocaleString('en-CA')}`);
export const phoneDisplay = (e164: string): string => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164; };
export const longDate = (iso: string | null | undefined): string => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)) : '');
