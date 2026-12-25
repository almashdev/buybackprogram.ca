import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { intakeCols, saleCols, type SaleRow } from '@/features/portal/sales';
import { Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Q { coming: SaleRow[]; bench: SaleRow[]; checks: SaleRow[]; returns: SaleRow[] }
// The Intake board: scan a device in, then work the bench. Also the app's Intake mode.
export default async function Intake() {
  const me = await requireStaff('/staff/intake');
  if (me.role !== 'admin' && me.role !== 'intake') redirect('/staff');
  const q = await ask<Q>('staff_read', 'intake_queue');
  return (
    <>
      <Head title="Intake" purpose="Receive devices by scanning the code on the packing slip, inspect them against the checklist, and send back what cannot be bought." />
      <Card title="Receive a device">
        <ActForm call="staff_do" name="intake_receive" guide="intake-receive" label="Receive" variant="primary" inline done="Received. It is on the bench list below.">
          <label className="pl" htmlFor="code">Scan or type the sale code</label><input id="code" name="code" data-guide="intake-code" className="pi" placeholder="BB-7K3M9Q" autoFocus autoComplete="off" autoCapitalize="characters" maxLength={12} />
        </ActForm>
      </Card>
      <Tiles items={[{ k: 'On their way', v: q.coming.length }, { k: 'On the bench', v: q.bench.length, warn: q.bench.length > 0 }, { k: 'IMEI checks to record', v: q.checks.length, warn: q.checks.length > 0 }, { k: 'To send back', v: q.returns.length, warn: q.returns.length > 0 }]} />
      <Card title="On the bench: inspect these" warn={q.bench.length > 0}><Table caption="Bench" rows={q.bench} cols={intakeCols} empty="The bench is clear." /></Card>
      <Card title="IMEI checks to record"><Table caption="IMEI checks" rows={q.checks} cols={intakeCols} empty="No checks waiting." /></Card>
      <Card title="To send back"><Table caption="Returns" rows={q.returns} cols={saleCols} empty="Nothing to send back." /></Card>
      <Card title="Signed and on their way"><Table caption="Coming" rows={q.coming} cols={intakeCols} empty="Nothing on its way." /></Card>
    </>
  );
}
