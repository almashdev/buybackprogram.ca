import { monthYear } from '@/lib/dates';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, cad } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

export interface Fm { assumptions: Array<{ key: string; label: string; unit: 'devices' | 'cents' | 'pct'; value: number }>;
  forecast: Array<{ month: string; devices: number; bought_cents: number; sold_cents: number; costs_cents: number; net_cents: number }>;
  actuals: Array<{ month: string; devices: number; bought_cents: number; sold_cents: number; costs_cents: number; net_cents: number }> }
const shown = (a: Fm['assumptions'][number]) => (a.unit === 'cents' ? String(a.value / 100) : String(a.value));
// The finance model for Finance and Admin: assumptions (Admin changes them), the 24-month forecast and each month's
// actuals beside it, as sheets to download.
export default async function Model() {
  const me = await requireStaff('/staff/model');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const d = await ask<Fm>('staff_read', 'finance_model');
  const act = new Map(d.actuals.map((a) => [a.month, a]));
  return (
    <>
      <Head title="Finance model" purpose="A forecast from the assumptions below. Real figures join it on the 2nd of the next month.">
        <a className="pb" download href={`/staff/model/export?sheet=forecast`}>Forecast CSV</a> <a className="pb" download href={`/staff/model/export?sheet=actuals`}>Actuals CSV</a> <a className="pb" download href={`/staff/model/export?sheet=assumptions`}>Assumptions CSV</a></Head>
      <Card title="Assumptions"><Table caption="Assumptions" list={{ tools: false }} rows={d.assumptions} cols={[{ head: 'Assumption', cell: (a) => a.label }, { head: 'Value', num: true, cell: (a) => a.unit === 'cents' ? cad(a.value) : a.unit === 'pct' ? `${a.value}%` : a.value },
        ...(me.role === 'admin' ? [{ head: 'Change', cell: (a: Fm['assumptions'][number]) => <ActForm call="admin_do" name="finance_assumption_set" hidden={{ key: a.key }} label="Save" inline done="Saved.">
          <label className="sr-only" htmlFor={`fa-${a.key}`}>{a.label}</label><input id={`fa-${a.key}`} name={a.unit === 'cents' ? '$:value' : 'value'} className="pi" defaultValue={shown(a)} style={{ width: '7rem' }} /></ActForm> }] : [])]} /></Card>
      <Card title="Forecast and actuals"><Table caption="Forecast" list={{ tools: false }} rows={d.forecast} cols={[{ head: 'Month', cell: (f) => monthYear(f.month) }, { head: 'Devices', num: true, cell: (f) => <>{f.devices}{act.has(f.month) ? <span className="pm"> ({act.get(f.month)!.devices})</span> : null}</> },
        { head: 'Paid out', num: true, cell: (f) => cad(f.bought_cents) }, { head: 'Sales', num: true, cell: (f) => cad(f.sold_cents) }, { head: 'Costs', num: true, cell: (f) => cad(f.costs_cents) },
        { head: 'Net', num: true, cell: (f) => <>{cad(f.net_cents)}{act.has(f.month) ? <span className="pm"> ({cad(act.get(f.month)!.net_cents)})</span> : null}</> }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>Figures in brackets are the month&apos;s actuals. Devices bought are stock until resold, so a month&apos;s actual net is cash, not profit.</p></Card>
      <Card title="Past months"><Table caption="Actuals" list={{ tools: false }} rows={d.actuals} empty="The first month is taken on the 2nd of next month." cols={[{ head: 'Month', cell: (a) => monthYear(a.month) }, { head: 'Devices', num: true, cell: (a) => a.devices },
        { head: 'Paid out', num: true, cell: (a) => cad(a.bought_cents) }, { head: 'Sales', num: true, cell: (a) => cad(a.sold_cents) }, { head: 'Costs', num: true, cell: (a) => cad(a.costs_cents) }, { head: 'Net', num: true, cell: (a) => cad(a.net_cents) }]} /></Card>
    </>
  );
}
