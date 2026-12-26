import 'server-only';
import { rpc } from './db';
import { searchListings, toSample } from '@/integrations/market/ebay';
import { KIJIJI_GAP_MS, KijijiClosed, KijijiHttp, kijijiSample, openKijiji, searchKijiji } from '@/integrations/market/kijiji';
import { NotSetUp } from '@/integrations/media';

// REQ-106: the daily market job. eBay asking prices come in as samples (when the key is set), then Kijiji asking prices (one page
// per model, politely, when robots.txt allows), then the database adds our own
// buys, rolls everything up and, only when the Admin setting market_apply is on, writes offers for rows nobody set by hand.
// One bad sample (the database refuses it) never ends a run.
async function addSample(s: { model: string; storage: string; condition: string; priceCents: number; ref: string }, source: string): Promise<boolean> {
  try {
    const r = await rpc<{ added?: boolean }>('market_sample_add', { p: { model: s.model, storage: s.storage, condition: s.condition, source, price_cents: s.priceCents, ref: s.ref } });
    return Boolean(r?.added);
  } catch { return false; }
}
export async function runMarket(): Promise<Record<string, unknown>> {
  let ebay = 0, ebayNote = 'ok';
  try {
    const list = await rpc<Array<{ slug: string; name: string }>>('market_models');
    for (const m of list.slice(0, 40)) {
      for (const l of await searchListings(`${m.name} unlocked`)) {
        const s = toSample(l, list);
        if (!s || s.model !== m.slug) continue;
        if (await addSample(s, 'ebay')) ebay += 1;
      }
    }
  } catch (e) { ebayNote = e instanceof NotSetUp ? 'eBay key not set up' : 'eBay failed'; }
  let kijiji = 0, failed = 0, kijijiNote = 'ok';
  try {
    const allowed = await openKijiji();
    const list = await rpc<Array<{ slug: string; name: string }>>('market_models');
    for (const m of list.slice(0, 40)) {
      try {
        for (const l of await searchKijiji(allowed, m.name)) {
          const s = kijijiSample(l, list);
          if (s && s.model === m.slug && await addSample(s, 'kijiji')) kijiji += 1;
        }
      } catch (e) {
        failed += 1;
        // a refusal or a rate limit means stop for today; any other error loses only this model
        if (e instanceof KijijiHttp && (e.status === 403 || e.status === 429)) { kijijiNote = `Kijiji refused (${e.status}), stopped for today`; break; }
      }
      await new Promise((done) => setTimeout(done, KIJIJI_GAP_MS));
    }
    if (kijijiNote === 'ok' && kijiji === 0) kijijiNote = failed ? `no samples added, ${failed} models failed` : 'no samples added';
    else if (kijijiNote === 'ok' && failed) kijijiNote = `ok, ${failed} models failed`;
  } catch (e) { kijijiNote = e instanceof KijijiClosed ? e.message : 'Kijiji failed'; }
  const t = await rpc<Record<string, unknown>>('market_tick');
  return { ...t, ebay_added: ebay, ebay: ebayNote, kijiji_added: kijiji, kijiji: kijijiNote, added: ebay + kijiji, note: ebayNote === 'ok' && kijijiNote === 'ok' ? undefined : `eBay: ${ebayNote}. Kijiji: ${kijijiNote}.` };
}
