// REQ-106: the words the market price screen uses on the website and in the app, so both say the same thing.
export const SOURCE_WORDS: Record<string, string> = { ebay: 'eBay', kijiji: 'Kijiji', own_buy: 'Our buys', manual_marketplace: 'Marketplace sample' };
export const SAMPLE_CONDITIONS: ReadonlyArray<{ value: string; label: string }> = [{ value: 'like-new', label: 'Like new' }, { value: 'good', label: 'Good' }, { value: 'fair', label: 'Fair' }];

export interface MarketRow { model: string; slug: string; storage: string; condition: string; median_cents: number; p25_cents: number; p75_cents: number; samples: number; sources: Record<string, number>;
  offer_cents: number; listing_cents: number; enough: boolean; updated_at: string; price_cents: number | null; pinned: boolean }

/** "eBay 6, Kijiji 3": the samples behind a price, by source, biggest first. */
export function sourceMix(sources: Record<string, number> | null | undefined): string {
  const list = Object.entries(sources ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${SOURCE_WORDS[k] ?? k} ${n}`);
  return list.length ? list.join(', ') : 'none';
}
