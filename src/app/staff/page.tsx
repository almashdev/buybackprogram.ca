import { exact } from '@/lib/cad';
import Link from 'next/link';
import { leadCols, type Lead } from '@/features/portal/leads';
import { ActForm } from '@/features/portal/Act';
import { Todos, type Todo } from '@/features/portal/Todos';
import { Badge, Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { StaffCalendar, type StaffCalendarData } from '@/features/calendar/StaffCalendar';
import { env } from '@/lib/env';
import { settle, settled } from '@/lib/settle';
import { CallTable, type CallRow } from '@/features/calls/StaffCalls';
import { WorkChats } from '@/features/onboarding/WorkChats';

interface Today { leads: { pool: number; mine: number; open: number; unanswered: number }; leads_today: number; quotes_today: number; todos_open: number; alerts_unread: number; visitors_live: number; checks_failing: number; newest: Lead[]; sales: { offers: number; coming: number; late: number; bench: number; final_offers: number; returns: number; paid_7d: number }; payouts: { due: number; due_cents: number; to_approve: number; late: number; sent_7d_cents: number }; ids_pending: number; dropoffs: Array<{ id: string; code: string; title: string; seller_name: string | null; day: string; time: string; past: boolean }>; calls: CallRow[] }
const EMPTY: Today = { leads: { pool: 0, mine: 0, open: 0, unanswered: 0 }, leads_today: 0, quotes_today: 0, todos_open: 0, alerts_unread: 0, visitors_live: 0, checks_failing: 0, newest: [], sales: { offers: 0, coming: 0, late: 0, bench: 0, final_offers: 0, returns: 0, paid_7d: 0 }, payouts: { due: 0, due_cents: 0, to_approve: 0, late: 0, sent_7d_cents: 0 }, ids_pending: 0, dropoffs: [], calls: [] };
export default async function StaffToday() {
  const me = await requireStaff('/staff');
  // each section reads on its own: one failed read leaves a note in its place, not a broken page (release 46 port)
  const desk = ['admin', 'sales', 'intake'].includes(me.role);
  const [today, todos, hi, cal] = await Promise.all([settled(ask<Today>('staff_read', 'today'), 'today'), settle(ask<Todo[]>('staff_read', 'todos_list'), [] as Todo[], 'todos'),
    settle(ask<{ name: string; set: boolean; part: string } | null>('staff_read', 'greeting'), null, 'greeting'), desk ? settle(ask<StaffCalendarData | null>('staff_read', 'dropoff_calendar'), null, 'calendar') : null]);
  const t = today.value ?? EMPTY;
  const admin = me.role === 'admin', sales = admin || me.role === 'sales', intake = admin || me.role === 'intake', finance = admin || me.role === 'finance';
  const late = { k: 'Late to arrive', v: t.sales.late, href: '/staff/sales?view=late', warn: t.sales.late > 0 };
  return (
    <>
      <Head title="Today" purpose={`${hi ? `${hi.part}, ${hi.name}. ` : ''}What needs you now.`}>
        <details><summary className="pm">{hi?.set ? 'Change the name we greet you by' : 'Choose the name we greet you by'}</summary>
          <ActForm call="staff_do" name="greeting_set" label="Save" inline done="Saved."><label className="sr-only" htmlFor="gr-n">Name to greet you by</label><input id="gr-n" name="greeting_name" className="pi" maxLength={40} defaultValue={hi?.name ?? ''} /></ActForm></details>
      </Head>
      <WorkChats />
      {today.ok ? null : <p className="pm" role="alert">The counts could not load just now. Reload the page in a moment; the rest of the portal works.</p>}
      {sales ? <Tiles title="Leads" items={[{ k: 'Open pool', v: t.leads.pool, href: '/staff/leads?scope=pool', warn: t.leads.pool > 0 }, { k: 'My leads', v: t.leads.mine, href: '/staff/leads?scope=mine' }, { k: 'Reply overdue', v: t.leads.unanswered, href: '/staff/leads', warn: t.leads.unanswered > 0 }]} /> : null}
      {sales ? <Tiles title="Offers" items={[{ k: 'Offers out', v: t.sales.offers, href: '/staff/sales' }, { k: 'Final offers waiting', v: t.sales.final_offers, href: '/staff/sales?view=here' }, ...(intake ? [] : [late])]} /> : null}
      {intake ? <Tiles title="Devices" items={[{ k: 'On their way', v: t.sales.coming, href: '/staff/sales?view=coming' }, late, { k: 'On the bench', v: t.sales.bench, href: '/staff/intake', warn: t.sales.bench > 0 }, { k: 'To send back', v: t.sales.returns, href: '/staff/intake', warn: t.sales.returns > 0 }]} /> : null}
      {sales && t.calls.length ? <Card title="Calls today and tomorrow"><CallTable caption="Calls today and tomorrow" rows={t.calls} admin={admin} empty="None booked." /></Card> : null}
      {desk ? <Card title="Drop-offs today and tomorrow"><Table caption="Drop-offs today and tomorrow" rows={t.dropoffs} empty="None booked." cols={[
        { head: 'When', cell: (d) => <>{d.day}, {d.time}{d.past ? <> <Badge tone="warm">not here yet</Badge></> : null}</> }, { head: 'Device', cell: (d) => <Link href={`/staff/sales/${d.id}`}>{d.code}: {d.title}</Link> }, { head: 'Seller', cell: (d) => d.seller_name ?? '' }]} />{cal ? <StaffCalendar d={cal} origin={env.appUrl} /> : null}</Card> : null}
      {finance ? <Tiles title="Sellers to pay" items={[{ k: 'Payouts to send', v: <>{t.payouts.due} <small>{exact(t.payouts.due_cents)}</small></>, href: '/staff/payouts', warn: t.payouts.due > 0 }, { k: 'Payouts late', v: t.payouts.late, href: '/staff/payouts?view=late', warn: t.payouts.late > 0 },
        ...(admin ? [{ k: 'Payouts to approve', v: t.payouts.to_approve, href: '/staff/payouts?view=approve', warn: t.payouts.to_approve > 0 }] : []), { k: 'IDs to review', v: t.ids_pending, href: '/staff/identity', warn: t.ids_pending > 0 }]} /> : null}
      {sales || finance ? <p className="pm" style={{ marginBottom: '1rem' }}>{sales ? <>Today: {t.leads_today} {t.leads_today === 1 ? 'lead' : 'leads'}, <Link href="/staff/quotes">{t.quotes_today} {t.quotes_today === 1 ? 'quote' : 'quotes'}</Link>, <Link href="/staff/live-map">{t.visitors_live} {t.visitors_live === 1 ? 'visitor' : 'visitors'} now</Link>. </> : null}{finance ? `Paid in 7 days: ${exact(t.payouts.sent_7d_cents)}.` : null}</p> : null}
      {sales ? <Card title="Newest leads"><Table caption="Newest leads" rows={t.newest} cols={leadCols} empty="No new leads. New requests appear here by themselves." /></Card> : null}
      <Card title={`To do (${t.todos_open})`}>
        <Todos role={me.role} caption="Open to-dos" list={{ tools: false }} rows={todos.filter((x) => !x.done_at).slice(0, 10)} empty="Nothing to do right now." />
        {t.todos_open > 10 ? <p className="pm" style={{ marginTop: '.75rem' }}><Link href="/staff/todos">See all {t.todos_open}</Link></p> : null}
      </Card>
    </>
  );
}
