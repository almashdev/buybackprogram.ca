import { H1, P, Row, Screen, Note, Card, Button } from '../../../ui';
import { useNav } from '../../../nav';
import { useMe } from '../../../auth';
import type { ScreenProps } from '../../types';
import { ActionForm, Load, Section, Tiles, useLoad, type ActionDef } from './kit';
import { cad, menuFor, when, KIND } from './logic';
import { useState } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
interface Today { role: string; name: string | null; greeting: { name: string; set: boolean; part: string } | null; counts_ok: boolean; today: R | null; todos: R[]; actions: { greeting: ActionDef; todo_close: ActionDef } }

/** /staff: what needs you now, for your role, and the menu of every page your role opens. */
export function StaffToday(_p: ScreenProps) {
  const s = useLoad<Today>('/staff/today', 20000); const { open } = useNav(); const { roles } = useMe(); const [edit, setEdit] = useState(false);
  return (
    <Load s={s}>{(d) => {
      const t: R = d.today ?? { leads: {}, sales: {}, payouts: {} };
      const admin = d.role === 'admin', sales = admin || d.role === 'sales', intake = admin || d.role === 'intake', fin = admin || d.role === 'finance';
      const L = t.leads ?? {}, S = t.sales ?? {}, Y = t.payouts ?? {};
      return (
        <Screen>
          <H1>Today</H1>
          <P quiet>{d.greeting ? `${d.greeting.part}, ${d.greeting.name}. ` : ''}What needs you now, for your role: leads and offers for Sales, the bench for Intake, payouts and ID checks for Finance.</P>
          <Button kind="quiet" title={d.greeting?.set ? 'Change the name we greet you by' : 'Choose the name we greet you by'} onPress={() => setEdit(!edit)} />
          {edit ? <ActionForm a={d.actions.greeting} onDone={() => { s.reload(); }} /> : null}
          {d.counts_ok ? null : <Note kind="warn">The counts could not load just now. Pull down to try again; the rest of the app works.</Note>}
          {sales ? <Tiles items={[{ k: 'Open pool', v: L.pool ?? 0, to: '/staff/leads?scope=pool', warn: (L.pool ?? 0) > 0 }, { k: 'My leads', v: L.mine ?? 0, to: '/staff/leads?scope=mine' }, { k: 'Reply overdue', v: L.unanswered ?? 0, to: '/staff/leads', warn: (L.unanswered ?? 0) > 0 },
            { k: 'Leads today', v: t.leads_today ?? 0 }, { k: 'Quotes today', v: t.quotes_today ?? 0, to: '/staff/quotes' }, { k: 'Visitors now', v: t.visitors_live ?? 0, to: '/staff/visitors' }, { k: 'To-dos open', v: t.todos_open ?? 0, to: '/staff/todos' }]} /> : null}
          <Tiles items={[
            ...(sales ? [{ k: 'Offers out', v: S.offers ?? 0, to: '/staff/sales' }, { k: 'Final offers waiting', v: S.final_offers ?? 0, to: '/staff/sales?view=here' }] : []),
            ...(intake ? [{ k: 'On their way', v: S.coming ?? 0, to: '/staff/intake' }, { k: 'On the bench', v: S.bench ?? 0, to: '/staff/intake', warn: (S.bench ?? 0) > 0 }, { k: 'To send back', v: S.returns ?? 0, to: '/staff/intake', warn: (S.returns ?? 0) > 0 }] : []),
            ...(fin ? [{ k: 'Payouts to send', v: `${Y.due ?? 0} (${cad(Y.due_cents ?? 0)})`, to: '/staff/payouts', warn: (Y.due ?? 0) > 0 }, { k: 'IDs to review', v: t.ids_pending ?? 0, to: '/staff/identity', warn: (t.ids_pending ?? 0) > 0 }, { k: 'Paid in 7 days', v: cad(Y.sent_7d_cents ?? 0) }] : []),
            ...(admin ? [{ k: 'Payouts to approve', v: Y.to_approve ?? 0, to: '/staff/payouts?view=approve', warn: (Y.to_approve ?? 0) > 0 }] : []),
            ...(!sales ? [{ k: 'To-dos open', v: t.todos_open ?? 0, to: '/staff/todos' }] : [])]} />
          {sales ? <Section title="Newest leads">
            {(t.newest ?? []).length === 0 ? <P quiet>No new leads. New requests appear here by themselves.</P> : (t.newest as R[]).map((l) => <Row key={l.id} title={`${l.name ?? 'No name'}: ${KIND[l.kind] ?? l.kind}`} detail={`${when(l.created_at)} · ${l.status}`} onPress={() => open(`/staff/leads/${l.id}`)} />)}
          </Section> : null}
          <Section title="To do">
            {d.todos.length === 0 ? <P quiet>Nothing to do right now.</P> : d.todos.map((x) => (
              <Card key={x.id}><Row title={x.title} detail={[x.detail, x.due ? `Due ${x.due}` : null].filter(Boolean).join(' · ') || undefined} onPress={x.url ? () => open(x.url) : undefined} />
                <ActionForm quiet a={d.actions.todo_close} values={{ id: x.id }} onDone={() => s.reload()} /></Card>))}
          </Section>
          <Section title="More">
            {menuFor(roles).map((m) => <Row key={m.to} title={m.label} onPress={() => open(m.to)} />)}
          </Section>
        </Screen>
      );
    }}</Load>
  );
}
