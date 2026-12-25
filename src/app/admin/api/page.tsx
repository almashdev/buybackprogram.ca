import { ActForm } from '@/features/portal/Act';
import { KeyTable, type Key } from '@/features/portal/ApiKeys';
import { Card, Head, Kv } from '@/features/portal/ui';
import { env } from '@/lib/env';
import { ask, requireAdmin } from '@/server/staff';

// API and connector, for Admin: every key and connected assistant, and a new key for a script or a report tool.
export default async function Api() {
  await requireAdmin('/admin/api');
  const d = await ask<{ rows: Key[]; enabled: boolean; per_minute: number; phone_per_minute: number }>('staff_read', 'api_keys_list');
  return (
    <>
      <Head title="API and connector" purpose="Connect an assistant such as Claude, or give a script a key. Each acts as one person with that person's role, and every change it makes is previewed first and kept in the audit log." />
      <Card title="Connect an assistant"><Kv rows={[['Connector address', `${env.appUrl}/api/mcp`], ['Access', d.enabled ? 'On' : 'Off (Settings, sign-in and API access)'], ['Calls a minute, per key', String(d.per_minute)], ['Calls a minute, per phone', String(d.phone_per_minute)]]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>In the assistant, add a custom connector with the address above. It opens our sign-in page; the person approves read only, or read and change. Every Admin gets an email when something connects.</p></Card>
      <Card title="New API key"><p className="pm" style={{ marginBottom: '.5rem' }}>The key is shown once, right after you make it. Send it as a bearer token to the connector address. It acts as you. For the phone app, each person makes their own key under Help, My account; every key is in the list below, and you can turn any of them off.</p>
        <ActForm call="admin_do" name="api_key_create" label="Make the key" show="token" done="Made. Copy the key now, it is not shown again:">
          <label className="pl" htmlFor="k-l">Name</label><input id="k-l" name="label" className="pi" maxLength={80} placeholder="Weekly report sheet" required />
          <label className="pl" htmlFor="k-s">It may</label><select id="k-s" name="scope" className="pi" defaultValue="read"><option value="read">Read only</option><option value="write">Read and change (each change previewed first)</option></select>
        </ActForm></Card>
      <Card title="Keys and connected assistants"><KeyTable rows={d.rows} showWho /></Card>
    </>
  );
}
