import { sourceName } from '@/lib/source-words';
import '@almash/kit/live-map/live-map.css';
import { SOUTHERN_ONTARIO } from '@almash/kit/live-map';
import { VisitorPulse } from '@almash/kit/live-map/VisitorPulse';
import { shortDay } from '@/lib/dates';
import { leadCols, type Lead } from '@/features/portal/leads';
import { Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';

interface Today { leads: { pool: number; open: number; unanswered: number }; leads_today: number; leads_7d: number; quotes_today: number; quotes_7d: number; quote_people_7d: number; quote_requests_7d: number; todos_open: number; visitors_live: number; checks_failing: number; by_source: Array<{ source: string; leads: number; won: number }>; newest: Lead[] }
export default async function AdminOverview() {
  await requireAdmin();
  const [t, staff] = await Promise.all([ask<Today>('staff_read', 'today'), ask<Array<{ id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }>>('admin_read', 'staff_list')]);
  return (
    <>
      <Head title="Overview" purpose="Quotes, leads, where they come from, and the health of the site." />
      <Tiles title="Needs you" items={[{ k: 'Open pool', v: t.leads.pool, warn: t.leads.pool > 0, href: '/staff/leads?scope=pool' }, { k: 'Reply overdue', v: t.leads.unanswered, warn: t.leads.unanswered > 0 }, { k: 'Site checks failing', v: t.checks_failing, warn: t.checks_failing > 0, href: '/admin/health' }]} />
      <Tiles title="Last 7 days" items={[{ k: 'Quotes', v: t.quotes_7d, href: '/staff/quotes' }, { k: 'Leads', v: t.leads_7d, href: '/staff/leads' }, { k: 'Quote to request', v: t.quote_people_7d ? `${Math.round((t.quote_requests_7d / t.quote_people_7d) * 100)}%` : 'n/a' }]} />
      <VisitorPulse endpoint="/api/staff/live-map" href="/staff/live-map" home={SOUTHERN_ONTARIO} />
      <Card title="Leads by source, 30 days"><Table caption="Leads by source" list={{ tools: false }} rows={t.by_source} empty="No leads yet." cols={[{ head: 'Source', cell: (s) => sourceName(s.source) }, { head: 'Leads', num: true, cell: (s) => s.leads }, { head: 'Won', num: true, cell: (s) => s.won }]} /></Card>
      <Card title="Newest leads"><Table caption="Newest leads" rows={t.newest} cols={leadCols} empty="No new leads." /></Card>
      <Card title={`Staff (${staff.length})`}><p className="pm" style={{ marginBottom: '.5rem' }}>People are added, given roles and suspended in the Almash hub. A suspended person loses access here on their next click.</p>
        <details><summary className="pl">Show everyone</summary><Table caption="Staff" rows={staff} empty="Nobody has signed in yet." cols={[{ head: 'Name', cell: (s) => s.name }, { head: 'Role', cell: (s) => s.role }, { head: 'Active', cell: (s) => s.active ? 'Yes' : 'Suspended' }, { head: 'Last sign-in', cell: (s) => shortDay(s.last_sign_in_at) }]} /></details></Card>
    </>
  );
}
