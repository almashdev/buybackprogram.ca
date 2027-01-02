import { exact } from '@/lib/cad';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { commissionPaid } from '@/features/payout-run/run';
import { ask, requireStaff } from '@/server/staff';

interface Row { staff_id: string; name: string; devices: number; per_device: number; cents: number; taken_back: number }
interface V { month: string; locked: boolean; rows: Row[]; tiers: Array<{ min_devices: number; per_device_cents: number }>; paid?: Record<string, { cents: number; paid_at: string | null }>; lines: Array<{ sale_code: string; sale_id: string; devices: number; cents: number; kind: string; note: string | null; at: string }> }
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
// Commissions: Sales see their own month and the sales behind it; Admin sees everyone, sets the tiers and locks a
// month that has ended (each person then gets their statement by email).
export default async function Commissions({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireStaff('/staff/commissions');
  if (me.role !== 'admin' && me.role !== 'sales') redirect('/staff');
  const q = await searchParams, month = /^\d{4}-\d{2}-01$/.test(q.month ?? '') ? q.month! : monthOf(new Date());
  const prev = new Date(`${month}T12:00:00`); prev.setMonth(prev.getMonth() - 1);
  const d = await ask<V>('staff_read', 'commissions_view', { month });
  const mine = d.rows.find((r) => r.staff_id === me.id);
  const paid = (id: string) => commissionPaid(d.paid?.[id]);
  return (
    <>
      <Head title="Commissions" purpose="Paid for every paid device on your sales. More devices in the month pay more for each."><a className="pb" href={`/staff/commissions?month=${monthOf(prev)}`}>Previous month</a></Head>
      <Card title={`${new Date(`${month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}${d.locked ? ' (locked)' : ''}`}>
        {mine ? <Kv rows={[['Paid devices', String(mine.devices)], ['Per device this month', exact(mine.per_device)], ['Taken back', exact(-mine.taken_back)], ['Commission', <b key="c">{exact(mine.cents)}</b>], ['Paid', paid(mine.staff_id)]]} /> : me.role === 'sales' ? <p className="pm">No paid devices on your sales yet this month.</p> : null}
        {me.role === 'admin' ? <Table caption="Commissions by person" list={{ tools: false }} rows={d.rows} empty="No commissions this month." cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Devices', num: true, cell: (r) => r.devices }, { head: 'Per device', num: true, cell: (r) => exact(r.per_device) }, { head: 'Taken back', num: true, cell: (r) => exact(-r.taken_back) }, { head: 'Commission', num: true, cell: (r) => exact(r.cents) }, { head: 'Paid', cell: (r) => paid(r.staff_id) }]} /> : null}
        {me.role === 'admin' && !d.locked ? <ActForm call="admin_do" name="commission_lock" hidden={{ month }} label="Lock the month and send statements" confirm="Lock this month? Each person gets their statement by email." done="Locked. Statements sent." /> : null}
      </Card>
      <Card title="Your sales behind it"><Table caption="Commission lines" rows={d.lines} empty="Nothing yet." cols={[{ head: 'Sale', cell: (l) => <a href={`/staff/sales/${l.sale_id}`}>{l.sale_code}</a> }, { head: 'What', cell: (l) => l.kind === 'earned' ? <Badge tone="ok">{l.devices} paid devices</Badge> : <Badge tone="warm">{exact(-l.cents)} taken back</Badge> }, { head: 'Why', cell: (l) => l.note ?? '' }, { head: 'When', cell: (l) => when(l.at) }]} /></Card>
      <Card title="Tiers"><Table caption="Commission tiers" list={{ tools: false }} rows={d.tiers} cols={[{ head: 'From devices in the month', num: true, cell: (t) => t.min_devices }, { head: 'Per device', num: true, cell: (t) => exact(t.per_device_cents) }]} />
        {me.role === 'admin' ? <ActForm call="admin_do" name="commission_tier_set" label="Save the tier" done="Saved.">
          <label className="pl" htmlFor="ct-m">From devices in the month</label><input id="ct-m" name="min_devices" className="pi" inputMode="numeric" style={{ width: '7rem' }} />
          <label className="pl" htmlFor="ct-c">Per device, in dollars</label><input id="ct-c" name="$:per_device_cents" className="pi" inputMode="decimal" style={{ width: '7rem' }} /></ActForm> : null}</Card>
    </>
  );
}
