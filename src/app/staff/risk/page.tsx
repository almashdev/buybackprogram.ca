import { exact } from '@/lib/cad';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Row { device_id: string; sale_id: string; sale_code: string; sale_status: string; model: string; imei_tail: string | null; serial_tail: string | null; check: 'pending' | 'clear' | 'flagged'; note: string | null; source: string | null; lock: string; at: string | null; cleared_reason: string | null; cleared_at: string | null; held_cents: number | null }
// The risk panel (Finance and Admin): every device on hold after its IMEI check, every device still waiting for one,
// and holds lifted in the last 30 days with the reason. A hold stops the payout until an Admin clears it on the sale.
export default async function Risk() {
  const me = await requireStaff('/staff/risk');
  if (!['admin', 'finance'].includes(me.role)) redirect('/staff');
  const d = await ask<{ rows: Row[]; flagged: number; waiting: number }>('staff_read', 'risk_list');
  return (
    <>
      <Head title="Risk" purpose="Nothing is paid for a device on hold until an Admin clears it on the sale, with a reason." />
      <Card title="Now"><Kv rows={[['On hold', d.flagged ? <Badge tone="bad">{d.flagged}</Badge> : '0'], ['Waiting for the check', String(d.waiting)]]} /></Card>
      <Card title="Devices"><Table caption="Risk" rowKey={(r) => r.device_id} list={{ filters: ['Check'] }} rows={d.rows} empty="Nothing on hold and nothing waiting." cols={[
        { head: 'Sale', cell: (r) => <Link href={`/staff/sales/${r.sale_id}`}>{r.sale_code}</Link> },
        { head: 'Device', cell: (r) => <>{r.model}{r.imei_tail ? `, IMEI ending ${r.imei_tail}` : r.serial_tail ? `, serial ending ${r.serial_tail}` : ''}</> },
        { head: 'Check', cell: (r) => <Badge tone={r.check === 'flagged' ? 'bad' : r.check === 'clear' ? 'ok' : 'warm'}>{r.check === 'clear' && r.cleared_at ? 'hold lifted' : r.check}</Badge> },
        { head: 'What was found', cell: (r) => <>{r.note ?? ''}{r.source ? ` (${r.source === 'provider' ? 'device check provider' : 'staff'})` : ''}{r.cleared_reason ? <><br /><span className="pm">Lifted {when(r.cleared_at)}: {r.cleared_reason}</span></> : null}</> },
        { head: 'Held', num: true, cell: (r) => r.check === 'flagged' ? exact(r.held_cents) : '' },
        { head: 'When', cell: (r) => when(r.at) },
      ]} /></Card>
    </>
  );
}
