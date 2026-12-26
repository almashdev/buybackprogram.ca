import Link from 'next/link';
import { Badge, cad, when } from './ui';

export interface Lead {
  id: string; created_at: string; kind: string; status: string; name: string | null; phone: string | null; email: string | null; has_phone: boolean; has_email: boolean;
  phone_unlocked?: boolean; phone_ask_open?: boolean; phone_unlocks?: Array<{ staff_id: string; name: string; since: string; by: string | null; reason: string | null }> | null; phone_people?: Array<{ id: string; name: string }> | null;
  device: Record<string, string | undefined>; company: string | null; value_cents: number | null; intent_score: number; intent_level: 'cold' | 'warm' | 'hot'; source: string; utm: Record<string, string>; referrer: string | null; heard_from: string | null;
  owner_id: string | null; owner_name: string | null; mine: boolean; claimed_at: string | null; first_reply_due_at: string | null; first_reply_at: string | null; last_contact_at: string | null; next_step: string | null;
  hold_until: string | null; held_by_other: boolean; outcome_reason: string | null; visitor: string | null; path: string | null;
}
export const KIND: Record<string, string> = { sell: 'Sell request', bulk: 'Bulk enquiry', contact: 'Message', ask_us: 'Price question', call: 'Call', unfinished: 'Unfinished form' };
export const what = (l: Lead) => l.kind === 'bulk' ? [l.company, l.device.device_count ? `${l.device.device_count} devices` : null].filter(Boolean).join(', ') : [l.device.model_name, l.device.storage, l.device.condition_label].filter(Boolean).join(', ');
/** The name, or what the person did leave: many requests carry only an address or a number. */
export const whoOf = (l: Pick<Lead, 'name' | 'company' | 'email' | 'phone'>) => l.name || l.company || l.email || l.phone || 'No name given';
export const leadCols = [
  { head: 'Received', cell: (l: Lead) => <Link href={`/staff/leads/${l.id}`} data-guide="lead-open">{when(l.created_at)}</Link> },
  { head: 'Type', cell: (l: Lead) => KIND[l.kind] ?? l.kind },
  { head: 'Who', cell: (l: Lead) => whoOf(l) },
  { head: 'What', cell: (l: Lead) => what(l) },
  { head: 'Value', num: true, cell: (l: Lead) => cad(l.value_cents) },
  { head: 'Intent', cell: (l: Lead) => <Badge tone={l.intent_level === 'hot' ? 'hot' : l.intent_level === 'warm' ? 'warm' : 'muted'}>{l.intent_level} {l.intent_score}</Badge> },
  { head: 'Status', cell: (l: Lead) => <>{l.status}{l.status === 'new' && !l.first_reply_at && l.first_reply_due_at && new Date(l.first_reply_due_at) < new Date() ? <> <Badge tone="bad">reply overdue</Badge></> : null}</> },
  { head: 'Held by', cell: (l: Lead) => l.owner_name ?? <Badge tone="warm">open pool</Badge> },
  { head: 'Next step', cell: (l: Lead) => l.next_step ?? '' }
];
