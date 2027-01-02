import Link from 'next/link';
import { WHY } from '@/features/inbound/sort';
import { ActForm } from './Act';
import { Badge, cad, when } from './ui';

export interface Lead {
  id: string; created_at: string; kind: string; status: string; name: string | null; phone: string | null; email: string | null; has_phone: boolean; has_email: boolean;
  phone_unlocked?: boolean; phone_ask_open?: boolean; phone_unlocks?: Array<{ staff_id: string; name: string; since: string; by: string | null; reason: string | null }> | null; phone_people?: Array<{ id: string; name: string }> | null;
  device: Record<string, string | undefined>; company: string | null; value_cents: number | null; intent_score: number; intent_level: 'cold' | 'warm' | 'hot'; source: string; source_channel: string | null; search_terms: string | null; utm: Record<string, string>; referrer: string | null; heard_from: string | null;
  owner_id: string | null; owner_name: string | null; mine: boolean; claimed_at: string | null; first_reply_due_at: string | null; first_reply_at: string | null; last_contact_at: string | null; next_step: string | null;
  hold_until: string | null; held_by_other: boolean; /** the turn (0181): who a new lead is offered to, and until when */ offered_until?: string | null; offered_name?: string | null; offered_mine?: boolean | null; outcome_reason: string | null; visitor: string | null; path: string | null;
}
export const KIND: Record<string, string> = { sell: 'Sell request', bulk: 'Bulk enquiry', contact: 'Message', ask_us: 'Price question', call: 'Call', unfinished: 'Unfinished form' };
/** Kinds of a person who wants to sell: the ones we can refuse or ask for a detail (app._lead_to_answer checks it again). */
export const SELLS = ['sell', 'bulk', 'ask_us'];
export const what = (l: Lead) => l.kind === 'bulk' ? [l.company, l.device.device_count ? `${l.device.device_count} devices` : null].filter(Boolean).join(', ') : [l.device.model_name, l.device.storage, l.device.condition_label].filter(Boolean).join(', ');
/** The name, or what the person did leave: many requests carry only an address or a number. */
export const whoOf = (l: Pick<Lead, 'name' | 'company' | 'email' | 'phone'>) => l.name || l.company || l.email || l.phone || 'No name given';
/** Whose turn it is (0181), or null. */
export const turnOf = (l: Pick<Lead, 'offered_until' | 'offered_name' | 'offered_mine'>) => !l.offered_until ? null : l.offered_mine ? `Your turn until ${when(l.offered_until)}` : `Offered to ${l.offered_name ?? 'a colleague'} until ${when(l.offered_until)}`;
export const leadCols = [
  { head: 'Received', cell: (l: Lead) => <Link href={`/staff/leads/${l.id}`} data-guide="lead-open">{when(l.created_at)}</Link> },
  { head: 'Type', cell: (l: Lead) => KIND[l.kind] ?? l.kind },
  { head: 'Who', cell: (l: Lead) => whoOf(l) },
  { head: 'What', cell: (l: Lead) => what(l) },
  { head: 'Value', num: true, cell: (l: Lead) => cad(l.value_cents) },
  { head: 'Intent', cell: (l: Lead) => <Badge tone={l.intent_level === 'hot' ? 'hot' : l.intent_level === 'warm' ? 'warm' : 'muted'}>{l.intent_level} {l.intent_score}</Badge> },
  { head: 'Source', cell: (l: Lead) => <>{l.source_channel ?? 'Direct'}{l.search_terms ? <><br /><span className="pm">{l.search_terms}</span></> : null}</> },
  { head: 'Status', cell: (l: Lead) => <>{l.status}{l.status === 'new' && !l.first_reply_at && l.first_reply_due_at && new Date(l.first_reply_due_at) < new Date() ? <> <Badge tone="bad">reply overdue</Badge></> : null}</> },
  { head: 'Held by', cell: (l: Lead) => l.owner_name ?? <Badge tone="warm">{turnOf(l) ?? 'open pool'}</Badge> },
  { head: 'Next step', cell: (l: Lead) => l.next_step ?? '' }
];

/** An email nobody selling a device writes (0148): no lead was made of it, and Sales can still make one. */
export interface Aside { id: string; at: string; from: string; name: string | null; subject: string; text: string; why: string }
export const asideCols = [
  { head: 'Received', cell: (e: Aside) => when(e.at) },
  { head: 'From', cell: (e: Aside) => <div className="ptable__long">{e.name ? `${e.name}, ` : ''}{e.from}</div> },
  { head: 'Email', cell: (e: Aside) => <div className="ptable__long"><b>{e.subject || 'No subject'}</b>{e.text && e.why !== 'code' ? <details><summary>Read it</summary>{e.text}</details> : null}</div> },
  { head: 'Why', cell: (e: Aside) => <Badge>{WHY[e.why] ?? e.why}</Badge> },
  { head: '', cell: (e: Aside) => (e.why === 'code' ? null : <ActForm call="staff_do" name="email_to_lead" hidden={{ id: e.id }} label="This is a customer" done="It is a lead now. They got our usual reply." />) }
];

/** An email of ours that came back, was marked as spam or could not be sent (0162). */
export interface Undelivered { id: string; at: string; to: string; what: string; why: string; url: string | null }
export const undeliveredCols = [
  { head: 'Sent', cell: (e: Undelivered) => when(e.at) },
  { head: 'To', cell: (e: Undelivered) => <div className="ptable__long">{e.to}</div> },
  { head: 'Email', cell: (e: Undelivered) => e.what },
  { head: 'Why', cell: (e: Undelivered) => <Badge tone="warm">{e.why}</Badge> },
  { head: '', cell: (e: Undelivered) => (e.url ? <Link href={e.url}>Open</Link> : null) }
];
