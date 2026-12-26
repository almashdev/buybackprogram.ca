import { leadCols, type Lead } from '@/features/portal/leads';
import { Head, Table, Tabs } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';

export default async function Leads({ searchParams }: { searchParams: Promise<{ scope?: string; view?: string; range?: string }> }) {
  await requireSales();
  const q = await searchParams, dash = q.view === 'dashboard';
  const scope = ['pool', 'mine', 'open', 'closed'].includes(q.scope ?? '') ? q.scope! : 'open';
  const stats = dash ? await ask<LeadDashboardData>('staff_read', 'lead_dashboard', { range: rangeOf(q.range) }) : null;
  const d = await ask<{ rows: Lead[]; counts: { pool: number; mine: number; open: number } }>('staff_read', 'leads_list', { scope });
  return (
    <>
      <Head title="Leads" purpose="Claim one from the open pool, call first when there is a number, then log the contact." />
      <Tabs current={dash ? '/staff/leads?view=dashboard' : `/staff/leads?scope=${scope}`} items={[['/staff/leads?scope=open', 'All open', d.counts.open], ['/staff/leads?scope=pool', 'Open pool', d.counts.pool], ['/staff/leads?scope=mine', 'Mine', d.counts.mine], ['/staff/leads?scope=closed', 'Closed'], ['/staff/leads?view=dashboard', 'Lead dashboard']]} />
      {stats ? <LeadDashboard d={stats} base="/staff/leads?view=dashboard" words={{ request: 'Sales started', win: 'Phones bought', money: 'Paid to sellers', off: 'Bonuses' }} />
        : <Table caption="Leads" list={{ filters: ['Status', 'Type', 'Held by'] }} rows={d.rows} cols={leadCols} empty="No leads in this view." />}
    </>
  );
}
