import 'server-only';
import { modeFor, NotSetUp } from '@/integrations/media';

// The ad accounts (Google Ads and Meta), one adapter with a fake. The server sends each active or paused campaign
// (headline, text, link with its campaign tag, daily budget, status) and gets back today's spend and clicks.
// Without the account keys in production nothing is sent. The keys are owner steps.
export interface AdRow { id: string; code: string; channel: 'google' | 'meta'; headline: string; body: string; daily_cents: number; status: string; external_id: string | null; link: string }
export interface AdDay { id: string; day: string; spend_cents: number; clicks: number; external_id: string | null }
const e = (k: string) => (process.env[k] ?? '').trim();
export async function syncAds(rows: AdRow[], day: string): Promise<AdDay[]> {
  const out: AdDay[] = [];
  for (const c of rows) {
    const m = modeFor(c.channel === 'google' ? 'GOOGLE_ADS_TOKEN' : 'META_ADS_TOKEN');
    if (m === 'off') continue;
    if (m === 'fake') { out.push({ id: c.id, day, spend_cents: 0, clicks: 0, external_id: c.external_id ?? `fake-${c.code}` }); continue; }
    const base = e(c.channel === 'google' ? 'GOOGLE_ADS_BRIDGE_URL' : 'META_ADS_BRIDGE_URL');
    if (!/^https:\/\//.test(base)) throw new NotSetUp('The ad account bridge');
    const r = await fetch(base, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${e(c.channel === 'google' ? 'GOOGLE_ADS_TOKEN' : 'META_ADS_TOKEN')}` },
      body: JSON.stringify({ campaign: c, day }) });
    const j = (await r.json().catch(() => ({}))) as { external_id?: string; spend_cents?: number; clicks?: number };
    if (!r.ok) throw new Error(`ads ${c.channel} ${r.status}`);
    out.push({ id: c.id, day, spend_cents: Math.max(0, Math.round(j.spend_cents ?? 0)), clicks: Math.max(0, Math.round(j.clicks ?? 0)), external_id: j.external_id ?? c.external_id });
  }
  return out;
}
