import { Button, Card, Disclosure, H1, Note, P, Row, Screen } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { ActionForm, Load, Section, useLoad, type ActionDef } from './kit';
import { day } from './logic';

// Booked calls (0175): the page with the calls and the hours, the line on Today and the part of a lead's page.
export interface CallRow { id: string; lead_id: string; name: string; company: string | null; staff: string; mine: boolean; when: string; day: string; time: string; minutes: number; status: 'booked' | 'cancelled' | 'done' | 'no_answer'; note: string | null; reason: string | null; by: 'lead' | 'staff'; started: boolean; over: boolean }
const state = (x: CallRow) => x.status === 'booked' ? (x.over ? 'say how it went' : x.started ? 'now' : null) : x.status === 'done' ? 'we talked' : x.status === 'no_answer' ? 'no answer' : 'cancelled';
/** One call as a line that opens its lead. */
export function CallLine({ x, admin }: { x: CallRow; admin: boolean }) {
  const { open } = useNav(), s = state(x);
  return <Row title={`${x.day}, ${x.time}${s ? ` (${s})` : ''}`} detail={[x.name, x.company, admin ? `with ${x.staff}` : null, x.reason ?? x.note].filter(Boolean).join(' \u00b7 ')} onPress={() => open(`/staff/leads/${x.lead_id}`)} />;
}
/** The call of a lead: when it is, and what can be done about it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function LeadCall({ l, acts, done }: { l: Record<string, any>; acts: ActionDef[]; done: () => void }) {
  const { open } = useNav(), c = l.calls as { next: CallRow | null; open: CallRow | null; slots: unknown[]; with: string | null } | undefined, n = c?.next ?? c?.open;
  if (!c || (!n && !acts.length)) return null;
  return (
    <Section title="Booked call">
      {n ? <P>{`${n.when}, ${n.minutes} minutes, ${n.mine ? 'with you' : `with ${n.staff}`}.${n.note ? ` They want to talk about: ${n.note}` : ''}`}</P>
        : <P quiet>{c.slots.length ? `They can pick an available time of ${c.with ?? 'the person who holds the lead'} by link, or you book it for them on the phone.` : 'No available times are set. You can still book a time here. To let leads pick one, set hours on Calls.'}</P>}
      {n || c.slots.length ? null : <Button kind="quiet" title="Open Calls" onPress={() => open('/staff/calls')} />}
      {acts.map((a) => a.fields.length && a.name !== 'call_outcome' ? <Disclosure key={a.name} title={a.name === 'call_book' ? 'Book it for them' : a.label}><ActionForm a={a} quiet onDone={done} /></Disclosure> : <ActionForm key={a.name} a={a} quiet onDone={done} />)}
    </Section>);
}

interface Calls { on: boolean; minutes: number; notice_hours: number; days_ahead: number; admin: boolean; free: number; next: CallRow[]; past: CallRow[]; hours: Array<{ id: string; staff: string; day: string; hours: string }>; off: Array<{ id: string; staff: string; from_day: string; to_day: string; reason: string | null; can: boolean }>;
  actions: { hours: ActionDef; off: ActionDef; hours_remove: ActionDef; off_remove: ActionDef } }
/** /staff/calls: the calls leads booked with Sales, and the hours they can pick from. */
export function StaffCalls(_p: ScreenProps) {
  const s = useLoad<Calls>('/staff/calls', 30000), done = () => { s.reload(); };
  return (
    <Load s={s}>{(d) => (
      <Screen onRefresh={s.reload}>
        <H1>Calls</H1>
        <P quiet>Calls that leads booked with Sales, and the hours they can pick from.</P>
        {!d.on ? <Note kind="warn">Booking a call is switched off in Settings.</Note> : !d.free ? <Note kind="warn">No time is open for leads. Add hours below.</Note> : null}
        <Section title="To come">{d.next.length ? d.next.map((x) => <CallLine key={x.id} x={x} admin={d.admin} />) : <P quiet>No call is booked. Send a lead the link from its page.</P>}</Section>
        <Section title="Weekly hours">
          <P quiet>{`Toronto time. A call takes ${d.minutes} minutes. A lead books at least ${d.notice_hours} hours and at most ${d.days_ahead} days ahead. ${d.admin ? 'Change this in Settings.' : 'An Admin sets this.'}`}</P>
          {d.hours.length ? d.hours.map((h) => <Card key={h.id}><Row title={`${h.day}, ${h.hours}`} detail={d.admin ? h.staff : undefined} /><ActionForm a={d.actions.hours_remove} values={{ id: h.id }} quiet onDone={done} /></Card>) : <P quiet>No hours yet.</P>}
          <ActionForm a={d.actions.hours} quiet onDone={done} />
        </Section>
        <Section title="Days off">
          {d.off.length ? d.off.map((o) => <Card key={o.id}><Row title={`${day(o.from_day)}${o.to_day !== o.from_day ? ` to ${day(o.to_day)}` : ''}`} detail={[o.staff, o.reason].filter(Boolean).join(', ')} />{o.can ? <ActionForm a={d.actions.off_remove} values={{ id: o.id }} quiet onDone={done} /> : null}</Card>) : <P quiet>No day off is set.</P>}
          <ActionForm a={d.actions.off} quiet onDone={done} />
        </Section>
        <Section title="Past calls">{d.past.length ? d.past.map((x) => <CallLine key={x.id} x={x} admin={d.admin} />) : <P quiet>No past calls.</P>}</Section>
      </Screen>
    )}</Load>);
}
