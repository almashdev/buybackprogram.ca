import 'server-only';
import { rpc } from './db';
import { searchListings, toSample } from '@/integrations/market/ebay';
import { NotSetUp } from '@/integrations/media';

// REQ-106: the daily market job. eBay asking prices come in as samples (when the key is set), then the database adds our own
// buys, rolls everything up and, only when the Admin setting market_apply is on, writes offers for rows nobody set by hand.
export async function runMarket(): Promise<Record<string, unknown>> {
  let ebay = 0, ebayNote = 'ok';
  try {
    const list = await rpc<Array<{ slug: string; name: string }>>('market_models');
    for (const m of list.slice(0, 40)) {
      for (const l of await searchListings(`${m.name} unlocked`)) {
        const s = toSample(l, list);
        if (!s || s.model !== m.slug) continue;
        const r = await rpc<{ added?: boolean }>('market_sample_add', { p: { model: s.model, storage: s.storage, condition: s.condition, source: 'ebay', price_cents: s.priceCents, ref: s.ref } });
        if (r?.added) ebay += 1;
      }
    }
  } catch (e) { ebayNote = e instanceof NotSetUp ? 'eBay key not set up' : 'eBay failed'; }
  const t = await rpc<Record<string, unknown>>('market_tick');
  return { ...t, ebay_added: ebay, ebay: ebayNote };
}
