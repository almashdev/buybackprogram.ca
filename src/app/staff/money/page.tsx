import { exact } from '@/lib/cad';
import { monthYear } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, when } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { ExpenseCheck, ExpensesCard } from '@/features/expenses/Expenses';
import type { ExpenseView } from '@/features/expenses/words';
import { ask, requireStaff } from '@/server/staff';

export interface Line { gl: string; label: string; side: 'in' | 'out'; cents: number; count: number }
interface V extends ExpenseView { month: string; status: 'live' | 'draft' | 'final'; statement: { lines: Line[]; in_cents: number; out_cents: number }; finalised_at: string | null; months: Array<{ month: string; status: string }> }
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
// Money for Finance and Admin: the company statement for a month (live, draft or final) and the expenses behind it.
export default async function Money({ searchParams }: { searchParams: Promise<{ month?: string; show?: string }> }) {
  const me = await requireStaff('/staff/money');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const q = await searchParams, month = /^\d{4}-\d{2}-01$/.test(q.month ?? '') ? q.month! : monthOf(new Date());
  const [d, tips] = await Promise.all([ask<V>('staff_read', 'money_view', { month }),
    settle(ask<{ people: Array<{ name: string; cents: number; n: number }>; rows: Array<{ code: string; cents: number; at: string; shares: Array<{ name: string; cents: number }> | null }> }>('staff_read', 'tips_report'), { people: [], rows: [] }, 'tips')]);
  const label = new Date(`${month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  // the To do of the first working day opens this list alone
  if (q.show === 'check' && !q.month) return <>
    <Head title="Expenses to check" purpose="What is missing over every month."><Link className="pb" href="/staff/money">Open Money</Link></Head>
    <ExpenseCheck v={d} always /></>;
  return (
    <>
      <Head title="Money" purpose="One month in and out. Last month's statement is drafted on the 1st; an Admin finalises it.">
        <a className="pb" href={`/staff/money/export?month=${month}`}>Statement CSV</a> <a className="pb" href={`/staff/money/export?month=${month}&what=expenses`}>Expenses CSV</a> <a className="pb" href={`/staff/money/pdf?month=${month}`}>Statement PDF</a></Head>
      <ExpenseCheck v={d} />
      <Card title={`${label}: ${d.status === 'live' ? 'so far' : d.status}`}>
        <Table caption="Company statement" list={{ tools: false }} rows={d.statement.lines} cols={[{ head: 'Account', cell: (l) => l.gl }, { head: 'Line', cell: (l) => l.label }, { head: 'Items', num: true, cell: (l) => l.count }, { head: 'In', num: true, cell: (l) => l.side === 'in' ? exact(l.cents) : '' }, { head: 'Out', num: true, cell: (l) => l.side === 'out' ? exact(l.cents) : '' }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>In {exact(d.statement.in_cents)}, out {exact(d.statement.out_cents)}. Device purchases are stock until resold, so this is cash for the month, not profit.</p>
        {me.role === 'admin' && d.status !== 'final' && month < monthOf(new Date()) ? <ActForm call="admin_do" name="statement_finalise" hidden={{ month }} label="Finalise this month" confirm="Finalise? The month then takes no more expenses." done="Final." /> : null}
        {d.months.length ? <p className="pm" style={{ marginTop: '.5rem' }}>Statements: {d.months.map((m) => <a key={m.month} href={`/staff/money?month=${m.month}`} style={{ marginRight: '.6rem' }}>{monthYear(m.month)} <Badge tone={m.status === 'final' ? 'ok' : 'warm'}>{m.status}</Badge></a>)}</p> : null}
      </Card>
      <ExpensesCard v={d} final={d.status === 'final'} />
      <Card title="Tips from sellers">
        <p className="pm" style={{ marginBottom: '.5rem' }}>Taken from the seller's payout and owed to staff (Tips payable, 2220), paid with pay.</p>
        <Table caption="Tips by person" list={{ tools: false }} rows={tips.people} empty="No tips yet." cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Tips', num: true, cell: (r) => r.n }, { head: 'Total', num: true, cell: (r) => exact(r.cents) }]} />
        {tips.rows.length ? <Table caption="Latest tips" rows={tips.rows.slice(0, 20)} cols={[{ head: 'Sale', cell: (r) => r.code }, { head: 'Tip', num: true, cell: (r) => exact(r.cents) }, { head: 'Split', cell: (r) => (r.shares ?? []).map((x) => `${x.name} ${exact(x.cents)}`).join(', ') }, { head: 'When', cell: (r) => when(r.at) }]} /> : null}
      </Card>
    </>
  );
}
