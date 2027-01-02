import { Linking, Platform, Share } from 'react-native';
import { Button, Card, Disclosure, H1, Note, P, Row, Screen } from '../../../ui';
import { stop } from '@almash/kit/time';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { ActionForm, Load, Section, Tiles, useLoad, type ActionDef } from './kit';
import { exact, day, when, KIND } from './logic';
import { CallLine, type CallRow } from './calls';
import { mayOpen } from '../../../portals/menu';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
interface Today { role: string; name: string | null; greeting: { name: string; set: boolean; part: string } | null; counts_ok: boolean; today: R | null; todos: R[]; news?: { release: string; summary: string; items: string[]; act: ActionDef } | null; work_chats?: Chats | null; calendar?: Cal | null; actions: { greeting: ActionDef; todo_close: ActionDef } }

type Cal = { url: string | null; add: string | null; read_at: string | null; act: ActionDef };
/** Under the drop-offs: the private address of this person's calendar. */
function DropoffCalendar({ k, done }: { k: Cal; done: () => void }) {
  return (
    <Disclosure title="See every booked drop-off in your own calendar">
      <P quiet>{k.url ? `This address is yours alone. It shows the sale code, the device and the time. ${k.read_at ? stop(`Your calendar read it ${when(k.read_at)}`) : 'No calendar has read it yet.'}` : 'You get a private address for your calendar app. It shows the sale code, the device and the time.'}</P>
      {k.url && Platform.OS === 'ios' ? <Button kind="quiet" title="Add it to the calendar of this phone" onPress={() => { Linking.openURL(k.add!).catch(() => {}); }} /> : null}
      {k.url ? <Button kind="quiet" title="Share or copy the address" onPress={() => { Share.share({ message: k.url! }).catch(() => {}); }} /> : null}
      {k.url ? <P quiet>In Google Calendar on a computer, choose Other calendars, From URL, and paste the address.</P> : null}
      <ActionForm a={k.act} quiet onDone={done} />
    </Disclosure>
  );
}
type Chats = { tag: string; groups: Array<{ grp: string; title: string; url: string | null; act: ActionDef }> };
/** The Work chats step of onboarding, shown until every group is confirmed. */
function WorkChats({ w, done }: { w: Chats; done: () => void }) {
  return (
    <Section title="Join the work chats">
      <P quiet>All work talk happens in the group chats. Join each group, then set your member tag in it so everyone knows who you are.</P>
      <P>{`Your member tag: ${w.tag}`}</P>
      {w.groups.map((g) => <Card key={g.grp}><P>{g.title}</P>
        {g.url ? <Button kind="quiet" title="Open the invite in WhatsApp" onPress={() => { Linking.openURL(g.url!).catch(() => {}); }} /> : <P quiet>The invite link is not set yet. Add it in Settings, and the team sees this group.</P>}
        {g.url ? <ActionForm a={g.act} quiet onDone={done} /> : null}</Card>)}
    </Section>
  );
}

/** /staff: what needs you now, for your role. */
export function StaffToday(_p: ScreenProps) {
  const s = useLoad<Today>('/staff/today', 20000); const { open } = useNav(); const done = () => { s.reload(); };
  return (
    <Load s={s}>{(d) => {
      const t: R = d.today ?? { leads: {}, sales: {}, payouts: {} };
      const admin = d.role === 'admin', sales = admin || d.role === 'sales', intake = admin || d.role === 'intake', fin = admin || d.role === 'finance';
      const L = t.leads ?? {}, S = t.sales ?? {}, Y = t.payouts ?? {};
      return (
        <Screen onRefresh={s.reload}>
          <H1>{d.greeting ? `${d.greeting.part}, ${d.greeting.name}` : 'Today'}</H1>
          <P quiet>What needs you now.</P>
          {d.news ? <Section title="What's new"><P>{d.news.summary}</P>{d.news.items.map((x) => <P key={x} quiet>{`\u2022 ${x}`}</P>)}<ActionForm a={d.news.act} quiet onDone={done} /></Section> : null}
          {d.work_chats ? <WorkChats w={d.work_chats} done={done} /> : null}
          {d.counts_ok ? null : <Note kind="warn">The counts could not load just now. Pull down to try again; the rest of the app works.</Note>}
          {sales ? <Tiles items={[{ k: 'Open pool', v: L.pool ?? 0, to: '/staff/leads?scope=pool', warn: (L.pool ?? 0) > 0 }, { k: 'My leads', v: L.mine ?? 0, to: '/staff/leads?scope=mine' }, { k: 'Reply overdue', v: L.unanswered ?? 0, to: '/staff/leads', warn: (L.unanswered ?? 0) > 0 },
            { k: 'Leads today', v: t.leads_today ?? 0 }, { k: 'Quotes today', v: t.quotes_today ?? 0, to: '/staff/quotes' }, { k: 'Visitors now', v: t.visitors_live ?? 0, to: '/staff/visitors' }, { k: 'To-dos open', v: t.todos_open ?? 0, to: '/staff/todos' }]} /> : null}
          <Tiles items={[
            ...(sales ? [{ k: 'Offers out', v: S.offers ?? 0, to: '/staff/sales' }, { k: 'Final offers waiting', v: S.final_offers ?? 0, to: '/staff/sales?view=here' }] : []),
            ...(intake ? [{ k: 'On their way', v: S.coming ?? 0, to: '/staff/intake' }, { k: 'On the bench', v: S.bench ?? 0, to: '/staff/intake', warn: (S.bench ?? 0) > 0 }, { k: 'To send back', v: S.returns ?? 0, to: '/staff/intake', warn: (S.returns ?? 0) > 0 }] : []),
            ...(fin ? [{ k: 'Payouts to send', v: `${Y.due ?? 0} (${exact(Y.due_cents ?? 0)})`, to: '/staff/payouts', warn: (Y.due ?? 0) > 0 }, { k: 'IDs to review', v: t.ids_pending ?? 0, to: '/staff/identity', warn: (t.ids_pending ?? 0) > 0 }, { k: 'Paid in 7 days', v: exact(Y.sent_7d_cents ?? 0) }] : []),
            ...(admin ? [{ k: 'Payouts to approve', v: Y.to_approve ?? 0, to: '/staff/payouts?view=approve', warn: (Y.to_approve ?? 0) > 0 }] : []),
            ...(!sales ? [{ k: 'To-dos open', v: t.todos_open ?? 0, to: '/staff/todos' }] : [])]} />
          {sales && (t.calls ?? []).length ? <Section title="Calls today and tomorrow">{(t.calls as CallRow[]).map((x) => <CallLine key={x.id} x={x} admin={admin} />)}</Section> : null}
          {sales || intake ? <Section title="Drop-offs today and tomorrow">
            {(t.dropoffs ?? []).length === 0 ? <P quiet>None booked.</P> : (t.dropoffs as R[]).map((x) => <Row key={x.id} title={`${x.day}, ${x.time}${x.past ? ' (not here yet)' : ''}`} detail={[`${x.code}: ${x.title}`, x.seller_name].filter(Boolean).join(' \u00b7 ')} onPress={() => open(`/staff/sales/${x.id}`)} />)}
            {d.calendar ? <DropoffCalendar k={d.calendar} done={done} /> : null}
          </Section> : null}
          {sales ? <Section title="Newest leads">
            {(t.newest ?? []).length === 0 ? <P quiet>No new leads. New requests appear here by themselves.</P> : (t.newest as R[]).map((l) => <Row key={l.id} title={`${l.name ?? 'No name'}: ${KIND[l.kind] ?? l.kind}`} detail={`${when(l.created_at)} · ${l.status}${l.owner_id && !l.mine ? ` · with ${l.owner_name ?? 'a colleague'}` : ''}`} onPress={admin || !l.owner_id || l.mine ? () => open(`/staff/leads/${l.id}`) : undefined} />)}
          </Section> : null}
          <Section title="To do">
            {d.todos.length === 0 ? <P quiet>Nothing to do right now.</P> : d.todos.map((x) => (
              <Card key={x.id}><Row title={x.title} detail={[x.detail, x.due ? `Due ${day(x.due)}` : null].filter(Boolean).join(' · ') || undefined} onPress={x.url && mayOpen(x.url, [d.role]) ? () => open(x.url) : undefined} />
                <ActionForm quiet a={d.actions.todo_close} values={{ id: x.id }} onDone={() => s.reload()} /></Card>))}
          </Section>
          <Disclosure title={d.greeting?.set ? 'Change the name we greet you by' : 'Choose the name we greet you by'}><ActionForm a={d.actions.greeting} quiet onDone={done} /></Disclosure>
        </Screen>
      );
    }}</Load>
  );
}
