import Link from 'next/link';
import { leadCols, type Lead } from '@/features/portal/leads';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Today { leads: { pool: number; mine: number; open: number; unanswered: number }; leads_today: number; quotes_today: number; todos_open: number; alerts_unread: number; visitors_live: number; checks_failing: number; newest: Lead[] }
interface Todo { id: string; title: string; detail: string | null; due: string | null; priority: number; done_at: string | null; url: string | null }
export default async function StaffToday() {
  const me = await requireStaff('/staff');
  const [t, todos] = await Promise.all([ask<Today>('staff_read', 'today'), ask<Todo[]>('staff_read', 'todos_list')]);
  const sales = me.role === 'admin' || me.role === 'sales';
  return (
    <>
      <Head title="Today" purpose="What needs you now: unclaimed leads first, then your to-dos." />
      <Tiles items={[{ k: 'Open pool', v: t.leads.pool, href: '/staff/leads?scope=pool', warn: t.leads.pool > 0 }, { k: 'My leads', v: t.leads.mine, href: '/staff/leads?scope=mine' }, { k: 'Reply overdue', v: t.leads.unanswered, href: '/staff/leads', warn: t.leads.unanswered > 0 },
        { k: 'Leads today', v: t.leads_today }, { k: 'Quotes today', v: t.quotes_today, href: '/staff/quotes' }, { k: 'Visitors now', v: t.visitors_live, href: '/staff/visitors' }, { k: 'To-dos open', v: t.todos_open, href: '/staff/todos' }]} />
      {sales ? <Card title="Newest leads"><Table caption="Newest leads" rows={t.newest} cols={leadCols} empty="No new leads. New requests appear here by themselves." /></Card> : null}
      <Card title="To do">
        <Table caption="Open to-dos" rows={todos.filter((x) => !x.done_at).slice(0, 10)} empty="Nothing to do right now." cols={[
          { head: 'Task', cell: (x) => x.url ? <Link href={x.url}>{x.title}</Link> : x.title }, { head: 'Detail', cell: (x) => x.detail ?? '' }, { head: 'Due', cell: (x) => x.due ?? '' },
          { head: '', cell: (x) => <ActForm call="staff_do" name="todo_close" hidden={{ id: x.id }} label="Done" inline /> }]} />
      </Card>
    </>
  );
}
