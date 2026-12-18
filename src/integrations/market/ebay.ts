import 'server-only';
import { modeFor, NotSetUp } from '@/integrations/media';
import type { Listing } from './parse.ts';
export { toSample, type Listing, type Sample } from './parse.ts';

// REQ-106: asking prices of used iPhones on eBay.ca through the eBay Browse API (application token; EBAY_CLIENT_ID and
// EBAY_CLIENT_SECRET, owner step). Active listings only: eBay does not give sold prices to this kind of key, so these are
// asking prices and the median rolls them up with the other sources. Only the fixed eBay hosts are called.
async function token(): Promise<string> {
  const id = process.env.EBAY_CLIENT_ID ?? '', secret = process.env.EBAY_CLIENT_SECRET ?? '';
  const r = await fetch('https://api.ebay.com/identity/v1/oauth2/token', { method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope' });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  if (!r.ok || !j.access_token) throw new Error(`ebay token ${r.status}`);
  return j.access_token;
}

/** Active used listings for one search phrase, priced in CAD. */
export async function searchListings(q: string): Promise<Listing[]> {
  const m = modeFor('EBAY_CLIENT_SECRET');
  if (m === 'off') throw new NotSetUp('The eBay key');
  if (m === 'fake') return [];
  const url = `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(q)}&category_ids=9355&limit=100&filter=${encodeURIComponent('conditionIds:{1500|2500|2750|3000},priceCurrency:CAD,itemLocationCountry:CA,buyingOptions:{FIXED_PRICE}')}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${await token()}`, 'x-ebay-c-marketplace-id': 'EBAY_CA' } });
  if (!r.ok) throw new Error(`ebay search ${r.status}`);
  const j = (await r.json()) as { itemSummaries?: Array<{ itemId: string; title: string; price?: { value?: string; currency?: string }; conditionId?: string }> };
  return (j.itemSummaries ?? []).flatMap((s) => {
    const cents = Math.round(Number(s.price?.value) * 100);
    return s.price?.currency === 'CAD' && Number.isFinite(cents) && s.conditionId ? [{ id: s.itemId, title: s.title, cents, conditionId: s.conditionId }] : [];
  });
}
