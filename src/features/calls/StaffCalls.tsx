import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Table } from '@/features/portal/ui';

// A booked call in the portal: the list, and the part of a lead's page. Used by Sales (their own calls) and Admin (all).
export interface CallRow { id: string; lead_id: string; name: string; company: string | null; staff: string; mine: boolean; when: string; day: string; time: string; minutes: number; status: 'booked' | 'cancelled' | 'done' | 'no_answer'; note: string | null; reason: string | null; by: 'lead' | 'staff'; started: boolean; over: boolean }
export interface LeadCalls { next: CallRow | null; open: CallRow | null; slots: Array<{ value: string; label: string }>; with: string | null; token: string }
const SAID: Record<CallRow['status'], string> = { booked: 'booked', cancelled: 'cancelled', done: 'we talked', no_answer: 'no answer' };
/** What a call needs now: a result when it is over, nothing while it is to come. */
const State = ({ c }: { c: CallRow }) => c.status === 'booked' ? (c.over ? <Badge tone="bad">say how it went</Badge> : c.started ? <Badge tone="hot">now</Badge> : <Badge tone="ok">booked</Badge>) : <Badge tone={c.status === 'done' ? 'ok' : 'muted'}>{SAID[c.status]}</Badge>;
export function CallTable({ rows, caption, admin, empty }: { rows: CallRow[]; caption: string; admin: boolean; empty: string }) {
  return <Table caption={caption} rows={rows} empty={empty} cols={[
    { head: 'When', cell: (c) => <>{c.day}, {c.time} <State c={c} /></> }, { head: 'Who', cell: (c) => <Link href={`/staff/leads/${c.lead_id}#call`}>{c.name}{c.company ? `, ${c.company}` : ''}</Link> },
    ...(admin ? [{ head: 'With', cell: (c: CallRow) => c.staff }] : []), { head: 'Note', cell: (c) => c.reason ?? c.note ?? '' }]} />;
}
/** An available time from the list, or any other time the two agreed. */
function Time({ slots, k }: { slots: LeadCalls['slots']; k: string }) {
  return <>{slots.length ? <><label className="pl" htmlFor={`slot-${k}`}>An available time</label><select id={`slot-${k}`} name="slot" className="pi" defaultValue=""><option value="">Choose a time</option>{slots.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></> : null}
    <label className="pl" htmlFor={`at-${k}`}>{slots.length ? 'Or another time (Toronto)' : 'Time (Toronto)'}</label><input id={`at-${k}`} name="at" type="datetime-local" className="pi" /></>;
}
export function LeadCall({ id, c, hasEmail, open }: { id: string; c: LeadCalls; hasEmail: boolean; open: boolean }) {
  const n = c.next;
  if (c.open && !n) return <Result c={c.open} />;
  if (n) return (
    <>
      <p className="pm" style={{ marginBottom: '.5rem' }}><b>{n.when}</b>, {n.minutes} minutes, {n.mine ? 'with you' : `with ${n.staff}`}. {n.by === 'lead' ? 'They booked it.' : 'Booked by staff.'}{n.note ? ` They want to talk about: ${n.note}` : ''}</p>
      {n.started ? <Result c={n} /> : <>
        <details><summary>Move the call</summary><ActForm call="staff_do" name="call_move" hidden={{ id: n.id }} label="Move the call" done="Done." show="message"><Time slots={c.slots} k="move" /></ActForm></details>
        <details style={{ marginTop: '.5rem' }}><summary>Cancel the call</summary><ActForm call="staff_do" name="call_cancel" hidden={{ id: n.id }} label="Cancel the call" variant="danger" done="Cancelled." confirm="Cancel this call? The lead gets an email when they gave an address."><label className="pl" htmlFor="call-why">Reason (optional, for the team)</label><input id="call-why" name="reason" className="pi" maxLength={300} /></ActForm></details></>}
    </>);
  if (!open) return null;
  return (
    <>
      <p className="pm" style={{ marginBottom: '.5rem' }}>{c.slots.length ? `They can pick an available time of ${c.with ?? 'the person who holds the lead'} by link, or you book it for them on the phone.` : <>No available times are set. You can still book a time here. To let leads pick one, set hours on <Link href="/staff/calls">Calls</Link>.</>}</p>
      {hasEmail && c.slots.length ? <ActForm call="staff_do" name="call_link_send" hidden={{ id }} label="Send them the link" done="Sent." /> : null}
      <details style={{ marginTop: '.5rem' }}><summary>Book it for them</summary><ActForm call="staff_do" name="call_book" hidden={{ id }} label="Book the call" variant="primary" done="Done." show="message"><Time slots={c.slots} k="book" />
        <label className="pl" htmlFor="call-note">Note (optional)</label><input id="call-note" name="note" className="pi" maxLength={500} /></ActForm></details>
    </>);
}
function Result({ c }: { c: CallRow }) {
  return <><p className="pm" style={{ marginBottom: '.5rem' }}>The call of {c.when}: how did it go?</p><ActForm call="staff_do" name="call_outcome" hidden={{ id: c.id }} label="Save the result" variant="primary"><label className="pl" htmlFor="call-result">Result</label><select id="call-result" name="result" className="pi" defaultValue=""><option value="" disabled>Choose one</option><option value="reached">We talked</option><option value="no_answer">No answer</option></select>
    <label className="pl" htmlFor="call-said">Note (optional)</label><input id="call-said" name="note" className="pi" maxLength={1500} /></ActForm></>;
}
