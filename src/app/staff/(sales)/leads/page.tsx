import { leadCols, type Lead } from '@/features/portal/leads';
import { Head, Table, Tabs } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

export default async function Leads({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await requireSales();
  const scope = ['pool', 'mine', 'open', 'closed'].includes((await searchParams).scope ?? '') ? (await searchParams).scope! : 'open';
  const d = await ask<{ rows: Lead[]; counts: { pool: number; mine: number; open: number } }>('staff_read', 'leads_list', { scope });
  return (
    <>
      <Head title="Leads" purpose="Every enquiry from the site, newest first. Claim one from the open pool, call first when there is a number, then log the contact." />
      <Tabs current={`/staff/leads?scope=${scope}`} items={[['/staff/leads?scope=open', 'All open', d.counts.open], ['/staff/leads?scope=pool', 'Open pool', d.counts.pool], ['/staff/leads?scope=mine', 'Mine', d.counts.mine], ['/staff/leads?scope=closed', 'Closed']]} />
      <Table caption="Leads" rows={d.rows} cols={leadCols} empty="No leads in this view." />
    </>
  );
}
