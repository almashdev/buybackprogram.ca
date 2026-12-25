import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, when } from '@/features/portal/ui';
import { ClearCodes } from '@/features/account/Forms';
import { StepUpAsk } from '@/features/account/StepUpAsk';
import { ask, requireAdmin } from '@/server/staff';
import { stepUp } from '@/server/step-up';

interface Row { id: string; name: string; role: string; last_seen_at: string | null; suspended_at: string | null; reason: string | null; restore_requested_at: string | null; money_code: boolean }
// Staff access (ported from CarmaCars release 48 CM): a staff account not used for the set number of days in a row is
// suspended (warned halfway); the person sees only the restore page. Admin restores it here; Admins are never suspended.
export default async function StaffAccess() {
  const me = await requireAdmin('/admin/staff-access');
  const ready = await stepUp(me);
  const d = await ask<{ days: number; rows: Row[] }>('admin_read', 'staff_access');
  const out = d.rows.filter((r) => r.suspended_at);
  return (
    <>
      <Head title="Staff access" purpose={`A staff account not used for ${d.days} days in a row is suspended; the person is warned first and can ask for access back. The number of days is in Settings (staff_inactive_days).`} />
      <Card title={`Suspended (${out.length})`} warn={out.some((r) => r.restore_requested_at)}>
        <Table caption="Suspended staff" rows={out} empty="Nobody is suspended." cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Role', cell: (r) => r.role }, { head: 'Since', cell: (r) => when(r.suspended_at) },
          { head: 'Why', cell: (r) => r.reason ?? '' }, { head: 'Asked back', cell: (r) => (r.restore_requested_at ? <Badge tone="hot">{when(r.restore_requested_at)}</Badge> : '') },
          { head: '', cell: (r) => <ActForm call="admin_do" name="staff_restore" hidden={{ staff_id: r.id }} label="Restore access" inline done="Restored. They have been emailed." /> }]} />
      </Card>
      <Card title="Everyone">
        <Table caption="Staff and last use" rows={d.rows} cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Role', cell: (r) => r.role }, { head: 'Last used the portal', cell: (r) => when(r.last_seen_at) || 'not yet' },
          { head: 'Access', cell: (r) => (r.suspended_at ? <Badge tone="bad">suspended</Badge> : <Badge tone="ok">active</Badge>) },
          { head: 'Money codes', cell: (r) => (!r.money_code ? 'not set up' : r.id === me.id ? 'set up' : ready === 'ok' ? <ClearCodes id={r.id} /> : 'set up') }]} />
        {ready !== 'ok' && d.rows.some((r) => r.money_code && r.id !== me.id) ? <StepUpAsk state={ready} next="/admin/staff-access" why="Somebody lost the phone with their money codes? To clear them, confirm it is you." /> : null}
      </Card>
    </>
  );
}
