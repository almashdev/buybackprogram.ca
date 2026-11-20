import Link from 'next/link';
import { leadCols, type Lead } from '@/features/portal/leads';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, Tiles, cad } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { settle, settled } from '@/lib/settle';
import { WorkChats } from '@/features/onboarding/WorkChats';

interface Today { leads: { pool: number; mine: number; open: number; unanswered: number }; leads_today: number; quotes_today: number; todos_open: number; alerts_unread: number; visitors_live: number; checks_failing: number; newest: Lead[]; sales: { offers: number; coming: number; bench: number; final_offers: number; returns: number; paid_7d: number }; payouts: { due: number; due_cents: number; to_approve: number; sent_7d_cents: number }; ids_pending: number }
const EMPTY: Today = { leads: { pool: 0, mine: 0, open: 0, unanswered: 0 }, leads_today: 0, quotes_today: 0, todos_open: 0, alerts_unread: 0, visitors_live: 0, checks_failing: 0, newest: [], sales: { offers: 0, coming: 0, bench: 0, final_offers: 0, returns: 0, paid_7d: 0 }, payouts: { due: 0, due_cents: 0, to_approve: 0, sent_7d_cents: 0 }, ids_pending: 0 };
interface Todo { id: string; title: string; detail: string | null; due: string | null; priority: number; done_at: string | null; url: string | null }
export default async function StaffToday() {
  const me = await requireStaff('/staff');
  // each section reads on its own: one failed read leaves a note in its place, not a broken page (release 46 port)
  const [today, todos, hi] = await Promise.all([settled(ask<Today>('staff_read', 'today'), 'today'), settle(ask<Todo[]>('staff_read', 'todos_list'), [] as Todo[], 'todos'),
    settle(ask<{ name: string; set: boolean; part: string } | null>('staff_read', 'greeting'), null, 'greeting')]);
  const t = today.value ?? EMPTY;
  const sales = me.role === 'admin' || me.role === 'sales';
  return (
    <>
      <Head title="Today" purpose={`${hi ? `${hi.part}, ${hi.name}. ` : ''}What needs you now, for your role: leads and offers for Sales, the bench for Intake, payouts and ID checks for Finance.`}>
        <details><summary className="pm">{hi?.set ? 'Change the name we greet you by' : 'Choose the name we greet you by'}</summary>
          <ActForm call="staff_do" name="greeting_set" label="Save" inline done="Saved."><label className="sr-only" htmlFor="gr-n">Name to greet you by</label><input id="gr-n" name="greeting_name" className="pi" maxLength={40} defaultValue={hi?.name ?? ''} /></ActForm></details>
      </Head>
      <WorkChats />
      {today.ok ? null : <p className="pm" role="alert">The counts could not load just now. Reload the page in a moment; the rest of the portal works.</p>}
      {sales ? <Tiles items={[{ k: 'Open pool', v: t.leads.pool, href: '/staff/leads?scope=pool', warn: t.leads.pool > 0 }, { k: 'My leads', v: t.leads.mine, href: '/staff/leads?scope=mine' }, { k: 'Reply overdue', v: t.leads.unanswered, href: '/staff/leads', warn: t.leads.unanswered > 0 },
        { k: 'Leads today', v: t.leads_today }, { k: 'Quotes today', v: t.quotes_today, href: '/staff/quotes' }, { k: 'Visitors now', v: t.visitors_live, href: '/staff/visitors' }, { k: 'To-dos open', v: t.todos_open, href: '/staff/todos' }]} /> : null}
      <Tiles items={[
        ...(sales ? [{ k: 'Offers out', v: t.sales.offers, href: '/staff/sales' }, { k: 'Final offers waiting', v: t.sales.final_offers, href: '/staff/sales?view=here' }] : []),
        ...(me.role === 'admin' || me.role === 'intake' ? [{ k: 'On their way', v: t.sales.coming, href: '/staff/intake' }, { k: 'On the bench', v: t.sales.bench, href: '/staff/intake', warn: t.sales.bench > 0 }, { k: 'To send back', v: t.sales.returns, href: '/staff/intake', warn: t.sales.returns > 0 }] : []),
        ...(me.role === 'admin' || me.role === 'finance' ? [{ k: 'Payouts to send', v: `${t.payouts.due} (${cad(t.payouts.due_cents)})`, href: '/staff/payouts', warn: t.payouts.due > 0 }, { k: 'IDs to review', v: t.ids_pending, href: '/staff/identity', warn: t.ids_pending > 0 }, { k: 'Paid in 7 days', v: cad(t.payouts.sent_7d_cents) }] : []),
        ...(me.role === 'admin' ? [{ k: 'Payouts to approve', v: t.payouts.to_approve, href: '/staff/payouts?view=approve', warn: t.payouts.to_approve > 0 }] : []),
        ...(!sales ? [{ k: 'To-dos open', v: t.todos_open, href: '/staff/todos' }] : [])]} />
      {sales ? <Card title="Newest leads"><Table caption="Newest leads" rows={t.newest} cols={leadCols} empty="No new leads. New requests appear here by themselves." /></Card> : null}
      <Card title="To do">
        <Table caption="Open to-dos" rows={todos.filter((x) => !x.done_at).slice(0, 10)} empty="Nothing to do right now." cols={[
          { head: 'Task', cell: (x) => x.url ? <Link href={x.url}>{x.title}</Link> : x.title }, { head: 'Detail', cell: (x) => x.detail ?? '' }, { head: 'Due', cell: (x) => x.due ?? '' },
          { head: '', cell: (x) => <ActForm call="staff_do" name="todo_close" hidden={{ id: x.id }} label="Done" inline /> }]} />
      </Card>
    </>
  );
}
