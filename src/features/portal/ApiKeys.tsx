import { ActForm } from './Act';
import { Badge, Table, when } from './ui';

export interface Key { id: string; label: string; tail: string; scope: 'read' | 'write'; who: string; mine: boolean; client: string | null; created_at: string; expires_at: string | null; last_used_at: string | null; calls: number; revoked_at: string | null }
// Keys and connected assistants: whose, what they may do, when last used, and a button to turn one off.
export function KeyTable({ rows, showWho }: { rows: Key[]; showWho?: boolean }) {
  return <Table caption="Keys and connected assistants" rows={rows} empty="Nothing connected yet." cols={[
    { head: 'Name', cell: (k) => <>{k.label}<br /><span className="pm">{k.client ? 'Connected assistant' : 'Phone or script key'} ending {k.tail}</span></> },
    ...(showWho ? [{ head: 'Acts as', cell: (k: Key) => k.who }] : []),
    { head: 'May', cell: (k) => <Badge tone={k.scope === 'write' ? 'warm' : 'ok'}>{k.scope === 'write' ? 'read and change' : 'read only'}</Badge> },
    { head: 'Last used', cell: (k) => k.last_used_at ? `${when(k.last_used_at)} (${k.calls} calls)` : 'never' },
    { head: 'Ends', cell: (k) => k.revoked_at ? `Turned off ${when(k.revoked_at)}` : k.expires_at ? when(k.expires_at) : 'when turned off' },
    { head: '', cell: (k) => k.revoked_at ? null : <ActForm call="staff_do" name="api_key_revoke" hidden={{ id: k.id }} label="Turn off" inline confirm="Turn this off now? Anything using it stops at once." done="Turned off." /> },
  ]} />;
}
