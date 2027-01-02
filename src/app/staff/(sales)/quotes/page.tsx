import { exact } from '@/lib/cad';
import Link from 'next/link';
import { Badge, Head, Table, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface Q { id: string; created_at: string; model_name: string; storage: string; condition: string; carrier_locked: boolean; quantity: number; unit_price_cents: number; valid_until: string; lead_id: string | null; lead_open: boolean; kept_email: boolean }
export default async function Quotes() {
  await requireSales();
  const rows = await ask<Q[]>('staff_read', 'quotes_list');
  return (
    <>
      <Head title="Quotes" purpose="Every quote the estimator has shown. One that became a request links to its lead." />
      <Table caption="Quotes" list={{ filters: ['Outcome'] }} rows={rows} empty="No quotes yet." cols={[{ head: 'Shown', cell: (q) => when(q.created_at) }, { head: 'Device', cell: (q) => `${q.model_name}, ${q.storage}, ${q.condition}${q.carrier_locked ? ', locked' : ''}` }, { head: 'Qty', num: true, cell: (q) => q.quantity },
        { head: 'Quote', num: true, cell: (q) => exact(q.unit_price_cents) }, { head: 'Held until', cell: (q) => when(q.valid_until) },
        { head: 'Outcome', cell: (q) => q.lead_id ? q.lead_open ? <Link href={`/staff/leads/${q.lead_id}`}>Sell request</Link> : 'Sell request' : q.kept_email ? <Badge tone="warm">saved by email</Badge> : <Badge>quote only</Badge> }]} />
    </>
  );
}
