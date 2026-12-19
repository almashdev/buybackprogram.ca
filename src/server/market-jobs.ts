import 'server-only';
import { rpc } from './db';
import { searchListings, toSample } from '@/integrations/market/ebay';
import { KIJIJI_GAP_MS, KijijiClosed, kijijiSample, openKijiji, searchKijiji } from '@/integrations/market/kijiji';
import { NotSetUp } from '@/integrations/media';

// REQ-106: the daily market job. eBay asking prices come in as samples (when the key is set), then Kijiji asking prices (one page
// per model, politely, when robots.txt allows), then the database adds our own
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
  let kijiji = 0, kijijiNote = 'ok';
  try {
    const allowed = await openKijiji();
    const list = await rpc<Array<{ slug: string; name: string }>>('market_models');
    for (const m of list.slice(0, 40)) {
      for (const l of await searchKijiji(allowed, m.name)) {
        const s = kijijiSample(l, list);
        if (!s || s.model !== m.slug) continue;
        const r = await rpc<{ added?: boolean }>('market_sample_add', { p: { model: s.model, storage: s.storage, condition: s.condition, source: 'kijiji', price_cents: s.priceCents, ref: s.ref } });
        if (r?.added) kijiji += 1;
      }
      await new Promise((done) => setTimeout(done, KIJIJI_GAP_MS));
    }
  } catch (e) { kijijiNote = e instanceof KijijiClosed ? e.message : 'Kijiji failed'; }
  const t = await rpc<Record<string, unknown>>('market_tick');
  return { ...t, ebay_added: ebay, ebay: ebayNote, kijiji_added: kijiji, kijiji: kijijiNote };
}
