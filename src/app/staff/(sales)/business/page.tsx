import { exact } from '@/lib/cad';
import Link from 'next/link';
import { STATUS } from '@/features/portal/sales';
import { Badge, Card, Head, Table, Tabs, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Row { lead_id: string; lead_open: boolean; at: string; company: string | null; name: string | null; count_band: string | null; types: string | null; lead_status: string; owner: string | null;
  sale_id: string | null; sale_code: string | null; sale_status: string | null; devices: number | null; offer_cents: number | null; final_cents: number | null }

// The business inbox: every company that asked to sell a fleet, from enquiry to bulk deal to statement.
export default async function Business({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireStaff('/staff/business');
  const view = (await searchParams).view === 'all' ? 'all' : 'open';
  const d = await ask<{ rows: Row[] }>('staff_read', 'business_list', { view });
  return (
    <>
      <Head title="Business" purpose="Start a deal from the enquiry, paste the device list, send one offer for the lot." />
      <Tabs current={`/staff/business?view=${view}`} items={[['/staff/business?view=open', 'Open'], ['/staff/business?view=all', 'All']]} />
      <Card title={view === 'all' ? 'Every business enquiry' : 'Open business enquiries and deals'}>
        <Table caption="Business enquiries" rows={d.rows} empty="No business enquiries yet. They arrive from the business form on the site." cols={[
          { head: 'Company', cell: (r) => r.lead_open ? <Link href={`/staff/leads/${r.lead_id}`}>{r.company ?? r.name ?? 'Company'}</Link> : r.company ?? r.name ?? 'Company' },
          { head: 'Asked', cell: (r) => when(r.at) },
          { head: 'Devices', cell: (r) => r.devices ?? (r.count_band ? `${r.count_band} (said)` : '') },
          { head: 'Types', cell: (r) => r.types ?? '' },
          { head: 'Deal', cell: (r) => r.sale_id ? <><Link href={`/staff/sales/${r.sale_id}`}>{r.sale_code}</Link> <Badge>{STATUS[r.sale_status ?? ''] ?? r.sale_status}</Badge></> : <Badge tone="warm">no deal yet</Badge> },
          { head: 'Value', num: true, cell: (r) => exact(r.final_cents ?? r.offer_cents) },
          { head: 'Owner', cell: (r) => r.owner ?? 'Open pool' },
        ]} />
      </Card>
    </>
  );
}
