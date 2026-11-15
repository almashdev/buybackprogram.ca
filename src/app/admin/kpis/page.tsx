import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table } from '@/features/portal/ui';
import { scoreCols, type Score } from '@/features/portal/Scorecard';
import { ask, requireAdmin } from '@/server/staff';

interface Target { kpi: string; role: string; label: string; unit: string; target: number; higher_is_better: boolean }
// KPIs for Admin: every person's scorecard this month, and the targets each role is measured against.
export default async function Kpis() {
  await requireAdmin('/admin/kpis');
  const d = await ask<{ targets: Target[]; people: Score[] }>('admin_read', 'kpi_board');
  return (
    <>
      <Head title="KPIs" purpose="Each person's measures this month against the targets for their role. Change a target here; everyone's scorecard uses it at once." />
      {d.people.map((p) => <Card key={p.name + p.role} title={`${p.name}, ${p.role}${p.mode_today ? `, ${p.mode_today} today` : ''}`}><Table caption={`Scorecard for ${p.name}`} rows={p.rows} cols={scoreCols} /></Card>)}
      <Card title="Targets"><Table caption="Targets" rows={d.targets} cols={[{ head: 'Role', cell: (t) => t.role }, { head: 'Measure', cell: (t) => `${t.label} (${t.higher_is_better ? 'higher is better' : 'lower is better'})` },
        { head: 'Target', cell: (t) => <ActForm call="admin_do" name="kpi_target_set" hidden={{ kpi: t.kpi }} label="Save" inline done="Saved."><label className="sr-only" htmlFor={`kt-${t.kpi}`}>Target</label><input id={`kt-${t.kpi}`} name="target" className="pi" defaultValue={String(t.target)} style={{ width: '6rem' }} /> {t.unit}</ActForm> }]} /></Card>
    </>
  );
}
