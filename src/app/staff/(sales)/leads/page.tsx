import { asideCols, leadCols, undeliveredCols, type Aside, type Lead, type Undelivered } from '@/features/portal/leads';
import { Head, Table, Tabs } from '@/features/portal/ui';
import { hottestFirst } from '@/lib/lead-order';
import { ask, requireSales } from '@/server/staff';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';

export default async function Leads({ searchParams }: { searchParams: Promise<{ scope?: string; view?: string; range?: string }> }) {
  await requireSales();
  const q = await searchParams, dash = q.view === 'dashboard', aside = q.view === 'aside', lost = q.view === 'undelivered';
  const scope = ['pool', 'mine', 'open', 'closed'].includes(q.scope ?? '') ? q.scope! : 'open';
  const stats = dash ? await ask<LeadDashboardData>('staff_read', 'lead_dashboard', { range: rangeOf(q.range) }) : null;
  const [mail, back, d] = await Promise.all([ask<Aside[]>('staff_read', 'emails_set_aside'), ask<Undelivered[]>('staff_read', 'emails_undelivered'), ask<{ rows: Lead[]; counts: { pool: number; mine: number; open: number } }>('staff_read', 'leads_list', { scope })]);
  return (
    <>
      <Head title="Leads" purpose={`${scope === 'closed' ? 'Newest' : 'Hottest'} first. Claim one from the open pool, call first when there is a number, then log the contact.`} />
      <Tabs current={dash ? '/staff/leads?view=dashboard' : aside ? '/staff/leads?view=aside' : lost ? '/staff/leads?view=undelivered' : `/staff/leads?scope=${scope}`} items={[['/staff/leads?scope=open', 'All open', d.counts.open], ['/staff/leads?scope=pool', 'Open pool', d.counts.pool], ['/staff/leads?scope=mine', 'Mine', d.counts.mine], ['/staff/leads?scope=closed', 'Closed'], ['/staff/leads?view=aside', 'Emails set aside', mail.length], ['/staff/leads?view=undelivered', 'Not delivered', back.length], ['/staff/leads?view=dashboard', 'Lead dashboard']]} />
      {stats ? <LeadDashboard d={stats} base="/staff/leads?view=dashboard" words={{ request: 'Sales started', win: 'Phones bought', money: 'Paid to sellers', off: 'Bonuses' }} />
        : aside ? <><p className="pm" style={{ marginBottom: '.75rem' }}>Newsletters, receipts, codes and sales pitches. They make no lead and get no answer. One is a customer? Press the button: they get our usual reply.</p>
          <Table caption="Emails set aside" rows={mail} cols={asideCols} empty="No email is set aside." /></>
        : lost ? <><p className="pm" style={{ marginBottom: '.75rem' }}>Our emails of the last 30 days that did not arrive. Call or text the person and ask for the right address.</p>
          <Table caption="Emails not delivered" rows={back} cols={undeliveredCols} empty="Every email arrived." /></>
        : <Table caption="Leads" list={{ filters: ['Status', 'Type', 'Held by', 'Source'] }} rows={scope === 'closed' ? d.rows : hottestFirst(d.rows)} cols={leadCols} empty="No leads in this view." />}
    </>
  );
}
