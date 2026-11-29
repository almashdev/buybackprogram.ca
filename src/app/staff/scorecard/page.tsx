import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, cad, when } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { scoreCols, type Score } from '@/features/portal/Scorecard';
import { ask, requireStaff } from '@/server/staff';

// Your scorecard: the measures for your role this month against their targets, and where you work today.
export default async function Scorecard() {
  await requireStaff('/staff/scorecard');
  const [d, tips] = await Promise.all([ask<Score>('staff_read', 'scorecard'),
    settle(ask<{ total_cents: number; month_cents: number; rows: Array<{ code: string; cents: number; why: string; at: string }> }>('staff_read', 'my_tips'), { total_cents: 0, month_cents: 0, rows: [] }, 'tips')]);
  return (
    <>
      <Head title="Scorecard" purpose="Your measures for this month against the team's targets. They count from the work you record in the portal, so a call or an email belongs in a note." />
      <Card title="Today"><ActForm call="staff_do" name="staff_mode_set" label="Save" inline done="Saved."><label className="pl" htmlFor="sm-m">Working today</label>
        <select id="sm-m" name="mode" className="pi" defaultValue={d.mode_today ?? 'office'}><option value="office">At the office</option><option value="remote">Remote</option><option value="off">Off today</option></select></ActForm></Card>
      <Card title={`${d.name}, ${new Date(`${d.month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}`}><Table caption="Scorecard" rows={d.rows} empty="Your role has no measures yet." cols={scoreCols} /></Card>
      <Card title="Your tips">
        <p className="pm" style={{ marginBottom: '.5rem' }}>Sellers may tip the team from their payout: half to the salesperson, half to whoever received the device. Tips are paid with your pay. This month {cad(tips.month_cents)}, in all {cad(tips.total_cents)}.</p>
        <Table caption="Your tips" rows={tips.rows} empty="No tips yet." cols={[{ head: 'Sale', cell: (r) => r.code }, { head: 'Your share', num: true, cell: (r) => cad(r.cents) }, { head: 'For', cell: (r) => (r.why === 'sales' ? 'the sale' : r.why === 'handoff' ? 'receiving the device' : 'both') }, { head: 'When', cell: (r) => when(r.at) }]} />
      </Card>
    </>
  );
}
