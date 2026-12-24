import { monthYear } from '@/lib/dates';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, cad, when } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { ask, requireStaff } from '@/server/staff';

export interface Line { gl: string; label: string; side: 'in' | 'out'; cents: number; count: number }
interface V { month: string; status: 'live' | 'draft' | 'final'; statement: { lines: Line[]; in_cents: number; out_cents: number }; finalised_at: string | null; expenses: Array<{ id: string; spent_on: string; category: string; gl: string; amount_cents: number; vendor: string; note: string | null }>;
  categories: Array<{ slug: string; label: string }>; months: Array<{ month: string; status: string }> }
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
// Money for Finance and Admin: the company statement for a month (live, draft or final) and the expenses behind it.
export default async function Money({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireStaff('/staff/money');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const q = await searchParams, month = /^\d{4}-\d{2}-01$/.test(q.month ?? '') ? q.month! : monthOf(new Date());
  const [d, tips] = await Promise.all([ask<V>('staff_read', 'money_view', { month }),
    settle(ask<{ people: Array<{ name: string; cents: number; n: number }>; rows: Array<{ code: string; cents: number; at: string; shares: Array<{ name: string; cents: number }> | null }> }>('staff_read', 'tips_report'), { people: [], rows: [] }, 'tips')]);
  const label = new Date(`${month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  return (
    <>
      <Head title="Money" purpose="Money in and out by ledger account for a month, and the expenses behind it (each is posted to the books at once; the GST/HST on a bill is an input tax credit). Last month's statement is drafted on the 1st; an Admin finalises it, and a final month takes no more changes.">
        <a className="pb" href={`/staff/money/export?month=${month}`}>Statement CSV</a> <a className="pb" href={`/staff/money/export?month=${month}&what=expenses`}>Expenses CSV</a> <a className="pb" href={`/staff/money/pdf?month=${month}`}>Statement PDF</a></Head>
      <Card title={`${label}: ${d.status === 'live' ? 'so far' : d.status}`}>
        <Table caption="Company statement" rows={d.statement.lines} cols={[{ head: 'Account', cell: (l) => l.gl }, { head: 'Line', cell: (l) => l.label }, { head: 'Items', num: true, cell: (l) => l.count }, { head: 'In', num: true, cell: (l) => l.side === 'in' ? cad(l.cents) : '' }, { head: 'Out', num: true, cell: (l) => l.side === 'out' ? cad(l.cents) : '' }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>In {cad(d.statement.in_cents)}, out {cad(d.statement.out_cents)}. Device purchases are stock until resold, so this is cash for the month, not profit.</p>
        {me.role === 'admin' && d.status !== 'final' && month < monthOf(new Date()) ? <ActForm call="admin_do" name="statement_finalise" hidden={{ month }} label="Finalise this month" confirm="Finalise? The month then takes no more expenses." done="Final." /> : null}
        {d.months.length ? <p className="pm" style={{ marginTop: '.5rem' }}>Statements: {d.months.map((m) => <a key={m.month} href={`/staff/money?month=${m.month}`} style={{ marginRight: '.6rem' }}>{monthYear(m.month)} <Badge tone={m.status === 'final' ? 'ok' : 'warm'}>{m.status}</Badge></a>)}</p> : null}
      </Card>
      <Card title="Expenses">
        {d.status !== 'final' ? <ActForm call="staff_do" name="expense_add" label="Add the expense" done="Added.">
          <label className="pl" htmlFor="ex-d">Date paid</label><input id="ex-d" name="spent_on" type="date" className="pi" required />
          <label className="pl" htmlFor="ex-c">Category</label><select id="ex-c" name="category" className="pi">{d.categories.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select>
          <label className="pl" htmlFor="ex-a">Total paid in dollars, tax included</label><input id="ex-a" name="$:amount_cents" className="pi" inputMode="decimal" required style={{ width: '8rem' }} />
          <label className="pl" htmlFor="ex-t">GST/HST on the bill (optional)</label><input id="ex-t" name="$:tax_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
          <label className="pl" htmlFor="ex-p">Paid from</label><select id="ex-p" name="paid_from" className="pi"><option value="1010">Bank account</option><option value="1020">Cash</option></select>
          <label className="pl" htmlFor="ex-v">Paid to</label><input id="ex-v" name="vendor" className="pi" maxLength={120} required />
          <label className="pl" htmlFor="ex-n">Note (optional)</label><input id="ex-n" name="note" className="pi" maxLength={300} /></ActForm> : null}
        <Table caption="Expenses" rows={d.expenses} empty="No expenses this month." cols={[{ head: 'Date', cell: (e) => e.spent_on }, { head: 'Category', cell: (e) => `${e.category} (${e.gl})` }, { head: 'Paid to', cell: (e) => e.vendor + (e.note ? `: ${e.note}` : '') }, { head: 'Amount', num: true, cell: (e) => cad(e.amount_cents) },
          { head: '', cell: (e) => d.status !== 'final' ? <ActForm call="staff_do" name="expense_remove" hidden={{ id: e.id }} label="Remove" inline confirm="Remove this expense?" done="Removed." /> : null }]} /></Card>
      <Card title="Tips from sellers">
        <p className="pm" style={{ marginBottom: '.5rem' }}>Taken from the seller's payout and owed to staff (Tips payable, 2220), paid with pay.</p>
        <Table caption="Tips by person" rows={tips.people} empty="No tips yet." cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Tips', num: true, cell: (r) => r.n }, { head: 'Total', num: true, cell: (r) => cad(r.cents) }]} />
        {tips.rows.length ? <Table caption="Latest tips" rows={tips.rows.slice(0, 20)} cols={[{ head: 'Sale', cell: (r) => r.code }, { head: 'Tip', num: true, cell: (r) => cad(r.cents) }, { head: 'Split', cell: (r) => (r.shares ?? []).map((x) => `${x.name} ${cad(x.cents)}`).join(', ') }, { head: 'When', cell: (r) => when(r.at) }]} /> : null}
      </Card>
    </>
  );
}
