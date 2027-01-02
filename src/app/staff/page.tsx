import { exact } from '@/lib/cad';
import Link from 'next/link';
import { BadgeCheck, Banknote, Clock3, HandCoins, Inbox, MessageCircleWarning, PackageSearch, Send, Truck, Undo2, Users, Wrench } from 'lucide-react';
import { TodayHero, type TodayTile } from '@almash/kit/ui/today';
import '@almash/kit/ui/today.css';
import { leadCols, type Lead } from '@/features/portal/leads';
import { ActForm } from '@/features/portal/Act';
import { TodoRows, type Todo } from '@/features/portal/Todos';
import { Badge, Card, Table, Tiles } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { StaffCalendar, type StaffCalendarData } from '@/features/calendar/StaffCalendar';
import { env } from '@/lib/env';
import { settle, settled } from '@/lib/settle';
import { CallTable, type CallRow } from '@/features/calls/StaffCalls';
import { WorkChats } from '@/features/onboarding/WorkChats';

interface Today { leads: { pool: number; mine: number; open: number; unanswered: number }; leads_today: number; quotes_today: number; todos_open: number; alerts_unread: number; visitors_live: number; checks_failing: number; newest: Lead[]; sales: { offers: number; coming: number; late: number; bench: number; final_offers: number; returns: number; paid_7d: number }; payouts: { due: number; due_cents: number; to_approve: number; late: number; sent_7d_cents: number }; ids_pending: number; dropoffs: Array<{ id: string; code: string; title: string; seller_name: string | null; day: string; time: string; past: boolean }>; calls: CallRow[] }
const EMPTY: Today = { leads: { pool: 0, mine: 0, open: 0, unanswered: 0 }, leads_today: 0, quotes_today: 0, todos_open: 0, alerts_unread: 0, visitors_live: 0, checks_failing: 0, newest: [], sales: { offers: 0, coming: 0, late: 0, bench: 0, final_offers: 0, returns: 0, paid_7d: 0 }, payouts: { due: 0, due_cents: 0, to_approve: 0, late: 0, sent_7d_cents: 0 }, ids_pending: 0, dropoffs: [], calls: [] };
// the two or three places each role goes to most, all of them open to it
const ACTIONS: Record<'admin' | 'sales' | 'intake' | 'finance', Array<[string, string]>> = {
  admin: [['Leads', '/staff/leads'], ['Intake', '/staff/intake'], ['Payouts', '/staff/payouts']],
  sales: [['Leads', '/staff/leads'], ['Sales', '/staff/sales'], ['Inbox', '/staff/inbox']],
  intake: [['Intake', '/staff/intake'], ['Sales', '/staff/sales'], ['Shop', '/staff/shop']],
  finance: [['Payouts', '/staff/payouts'], ['ID checks', '/staff/identity'], ['Money', '/staff/money']]
};
export default async function StaffToday() {
  const me = await requireStaff('/staff');
  // each section reads on its own: one failed read leaves a note in its place, not a broken page (release 46 port)
  const desk = ['admin', 'sales', 'intake'].includes(me.role);
  const [today, todos, hi, cal] = await Promise.all([settled(ask<Today>('staff_read', 'today'), 'today'), settled(ask<Todo[]>('staff_read', 'todos_list'), 'todos'),
    settle(ask<{ name: string; set: boolean; part: string } | null>('staff_read', 'greeting'), null, 'greeting'), desk ? settle(ask<StaffCalendarData | null>('staff_read', 'dropoff_calendar'), null, 'calendar') : null]);
  const t = today.value ?? EMPTY;
  const admin = me.role === 'admin', sales = admin || me.role === 'sales', intake = admin || me.role === 'intake', finance = admin || me.role === 'finance';
  const late: TodayTile = { label: 'Late to arrive', value: t.sales.late, href: '/staff/sales?view=late', icon: <Clock3 />, urgent: true };
  // a figure that did not load is left out: a zero would say nothing is waiting
  const tiles: TodayTile[] = !today.ok ? [] : [
    ...(sales ? [
      { label: 'Open pool', value: t.leads.pool, href: '/staff/leads?scope=pool', icon: <Inbox />, urgent: true },
      { label: 'My leads', value: t.leads.mine, href: '/staff/leads?scope=mine', icon: <Users /> },
      { label: 'Reply overdue', value: t.leads.unanswered, href: '/staff/leads', icon: <MessageCircleWarning />, urgent: true },
      { label: 'Offers out', value: t.sales.offers, href: '/staff/sales', icon: <Send /> },
      { label: 'Final offers waiting', value: t.sales.final_offers, href: '/staff/sales?view=here', icon: <HandCoins /> },
      ...(intake ? [] : [late])
    ] : []),
    ...(intake ? [
      { label: 'On their way', value: t.sales.coming, href: '/staff/sales?view=coming', icon: <Truck /> },
      late,
      { label: 'On the bench', value: t.sales.bench, href: '/staff/intake', icon: <Wrench />, urgent: true },
      { label: 'To send back', value: t.sales.returns, href: '/staff/intake', icon: <Undo2 />, urgent: true }
    ] : []),
    ...(finance ? [
      { label: 'Payouts to send', value: t.payouts.due, href: '/staff/payouts', icon: <Banknote />, urgent: true, note: exact(t.payouts.due_cents) },
      { label: 'Payouts late', value: t.payouts.late, href: '/staff/payouts?view=late', icon: <Clock3 />, urgent: true },
      ...(admin ? [{ label: 'Payouts to approve', value: t.payouts.to_approve, href: '/staff/payouts?view=approve', icon: <BadgeCheck />, urgent: true }] : []),
      { label: 'IDs to review', value: t.ids_pending, href: '/staff/identity', icon: <PackageSearch />, urgent: true }
    ] : [])
  ];
  const waiting = tiles.filter((x) => x.urgent && x.value > 0);
  const open = today.ok ? t.todos_open : 0;
  const lead = !today.ok ? 'We could not read what is waiting just now.'
    : [waiting.length === 1 ? `${waiting[0]!.label}: ${waiting[0]!.value}.` : waiting.length ? `${waiting.length} queues are waiting for a person, shown in red.` : '',
      open ? `${open} ${open === 1 ? 'to-do is' : 'to-dos are'} open.` : ''].filter(Boolean).join(' ') || 'All clear. Nothing is waiting on you.';
  const now = new Date();
  const at = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', ...o }).format(now), hour = Number(at({ hour: 'numeric', hourCycle: 'h23' }));
  const part = hi?.part ?? `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}`;
  return (
    <>
      <div className="today-portal">
        <TodayHero link={Link} eyebrow={at({ weekday: 'long', month: 'long', day: 'numeric' })} title={hi?.name ? `${part}, ${hi.name}` : part} lead={lead}
          actions={(ACTIONS[me.role as keyof typeof ACTIONS] ?? []).map(([label, href]) => ({ label, href }))} tiles={tiles} />
      </div>
      <details className="today-name"><summary className="pm">{hi?.set ? 'Change the name we greet you by' : 'Choose the name we greet you by'}</summary>
        <ActForm call="staff_do" name="greeting_set" label="Save" inline done="Saved."><label className="sr-only" htmlFor="gr-n">Name to greet you by</label><input id="gr-n" name="greeting_name" className="pi" maxLength={40} defaultValue={hi?.name ?? ''} /></ActForm></details>
      <WorkChats />
      {today.ok ? null : <p className="pm" role="alert">The counts could not load just now. Reload the page in a moment; the rest of the portal works.</p>}
      {today.ok && (sales || finance) ? <Tiles title="So far" items={[
        ...(sales ? [{ k: 'Leads today', v: t.leads_today }, { k: 'Quotes today', v: t.quotes_today, href: '/staff/quotes' }, { k: 'Visitors now', v: t.visitors_live, href: '/staff/live-map' }] : []),
        ...(finance ? [{ k: 'Paid in 7 days', v: exact(t.payouts.sent_7d_cents) }] : [])]} /> : null}
      {sales && t.calls.length ? <Card title="Calls today and tomorrow"><CallTable caption="Calls today and tomorrow" rows={t.calls} admin={admin} empty="None booked." /></Card> : null}
      {desk ? <Card title="Drop-offs today and tomorrow"><Table caption="Drop-offs today and tomorrow" rows={t.dropoffs} empty={today.ok ? 'None booked.' : 'The drop-offs could not load just now.'} cols={[
        { head: 'When', cell: (d) => <>{d.day}, {d.time}{d.past ? <> <Badge tone="warm">not here yet</Badge></> : null}</> }, { head: 'Device', cell: (d) => <Link href={`/staff/sales/${d.id}`}>{d.code}: {d.title}</Link> }, { head: 'Seller', cell: (d) => d.seller_name ?? '' }]} />{cal ? <StaffCalendar d={cal} origin={env.appUrl} /> : null}</Card> : null}
      {today.ok && sales ? <Card title="Newest leads"><Table caption="Newest leads" rows={t.newest} cols={leadCols} empty="No new leads. New requests appear here by themselves." /></Card> : null}
      <Card title={today.ok ? `To do (${t.todos_open})` : 'To do'}>
        {todos.ok ? <TodoRows role={me.role} rows={todos.value.filter((x) => !x.done_at).slice(0, 10)} empty="Nothing to do right now." />
          : <p className="pm" role="alert">The to-dos could not load just now. Reload the page in a moment.</p>}
        {today.ok && t.todos_open > 10 ? <p style={{ marginTop: '.75rem' }}><Link href="/staff/todos" className="pb">See all {t.todos_open}</Link></p> : null}
      </Card>
    </>
  );
}
