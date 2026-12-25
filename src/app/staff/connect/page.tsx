import { KeyTable, type Key } from '@/features/portal/ApiKeys';
import { Card, Head, Kv } from '@/features/portal/ui';
import { env } from '@/lib/env';
import { ask, requireStaff } from '@/server/staff';

// For every role: connect an assistant that works as you, and see or turn off what you connected.
export default async function Connect() {
  await requireStaff('/staff/connect');
  const d = await ask<{ rows: Key[]; enabled: boolean }>('staff_read', 'api_keys_list');
  return (
    <>
      <Head title="Connect an assistant" purpose="An assistant such as Claude can read your leads, sales and prices and, if you allow it, add notes, To dos and messages for you. It has exactly your access, and shows you every change before making it." />
      <Card title="How to connect"><Kv rows={[['Connector address', `${env.appUrl}/api/mcp`], ['Access', d.enabled ? 'On' : 'Switched off by an Admin']]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>Add a custom connector in the assistant with this address, sign in here when it asks, and choose read only or read and change. Payouts and holds always stay in the portal.</p></Card>
      <Card title="What you connected"><KeyTable rows={d.rows.filter((k) => k.mine && k.client)} /></Card>
    </>
  );
}
