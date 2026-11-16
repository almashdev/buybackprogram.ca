import 'server-only';
import { modeFor } from '@/integrations/media';

// The partner CRM (HubSpot by default), one adapter with a fake: a lead becomes a contact with the lead's fields as
// properties, updated in place on later changes. Without CRM_API_KEY in production the sync waits.
const e = (k: string) => (process.env[k] ?? '').trim();
const HUBSPOT = 'https://api.hubapi.com/crm/v3/objects/contacts';
export interface CrmLead { id: string; name: string | null; email: string | null; phone: string | null; kind: string; company: string | null; device: string | null; value_cents: number | null; status: string; intent: string | null; owner: string | null; created_at: string }
export async function upsertLead(l: CrmLead, externalId: string | null): Promise<string | null> {
  const m = modeFor('CRM_API_KEY');
  if (m === 'off') return null;
  if (m === 'fake') return externalId ?? `fake-${l.id.slice(0, 8)}`;
  const [first, ...rest] = (l.name ?? '').split(' ');
  const properties = { email: l.email ?? undefined, phone: l.phone ?? undefined, firstname: first || undefined, lastname: rest.join(' ') || undefined, company: l.company ?? undefined,
    lifecyclestage: l.status === 'won' ? 'customer' : 'lead', buyback_lead_id: l.id, buyback_kind: l.kind, buyback_device: l.device ?? undefined,
    buyback_value: l.value_cents !== null ? (l.value_cents / 100).toFixed(2) : undefined, buyback_status: l.status, buyback_intent: l.intent ?? undefined, buyback_owner: l.owner ?? undefined };
  const r = await fetch(externalId ? `${HUBSPOT}/${encodeURIComponent(externalId)}` : HUBSPOT, { method: externalId ? 'PATCH' : 'POST', signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${e('CRM_API_KEY')}` }, body: JSON.stringify({ properties }) });
  const j = (await r.json().catch(() => ({}))) as { id?: string };
  if (!r.ok || !j.id) throw new Error(`crm ${r.status}`);
  return j.id;
}
