import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table } from '@/features/portal/ui';
import { scoreCols, type Score } from '@/features/portal/Scorecard';
import { ask, requireStaff } from '@/server/staff';

// Your scorecard: the measures for your role this month against their targets, and where you work today.
export default async function Scorecard() {
  await requireStaff('/staff/scorecard');
  const d = await ask<Score>('staff_read', 'scorecard');
  return (
    <>
      <Head title="Scorecard" purpose="Your measures for this month against the team's targets. They count from the work you record in the portal, so a call or an email belongs in a note." />
      <Card title="Today"><ActForm call="staff_do" name="staff_mode_set" label="Save" inline done="Saved."><label className="pl" htmlFor="sm-m">Working today</label>
        <select id="sm-m" name="mode" className="pi" defaultValue={d.mode_today ?? 'office'}><option value="office">At the office</option><option value="remote">Remote</option><option value="off">Off today</option></select></ActForm></Card>
      <Card title={`${d.name}, ${new Date(`${d.month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}`}><Table caption="Scorecard" rows={d.rows} empty="Your role has no measures yet." cols={scoreCols} /></Card>
    </>
  );
}
