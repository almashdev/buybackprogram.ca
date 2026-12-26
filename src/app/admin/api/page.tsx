import { ScriptKeyForm } from '@/features/account/Forms';
import { StepUpAsk } from '@/features/account/StepUpAsk';
import { KeyTable, type Key } from '@/features/portal/ApiKeys';
import { Card, Head, Kv } from '@/features/portal/ui';
import { env } from '@/lib/env';
import { ask, requireAdmin } from '@/server/staff';
import { stepUp } from '@/server/step-up';

// API and connector, for Admin: every key and connected assistant, and a new key for a script or a report tool.
export default async function Api() {
  const me = await requireAdmin('/admin/api');
  const [ready, d] = await Promise.all([stepUp(me), ask<{ rows: Key[]; enabled: boolean; per_minute: number; phone_per_minute: number }>('staff_read', 'api_keys_list')]);
  return (
    <>
      <Head title="API and connector" purpose="Each key acts as one person, with that person's role. Every change is in the audit log." />
      <Card title="Connect an assistant"><Kv rows={[['Connector address', `${env.appUrl}/api/mcp`], ['Access', d.enabled ? 'On' : 'Off (Settings, sign-in and API access)'], ['Calls a minute, per key', String(d.per_minute)], ['Calls a minute, per phone', String(d.phone_per_minute)]]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>In the assistant, add a custom connector with the address above. It opens our sign-in page; the person approves read only, or read and change. Every Admin gets an email when something connects.</p></Card>
      <Card title="New API key"><p className="pm" style={{ marginBottom: '.5rem' }}>The key is shown once and acts as you. Send it as a bearer token to the connector address. For the phone app, each person makes their own key under Help, My account.</p>
        {ready === 'ok' ? <ScriptKeyForm /> : <StepUpAsk state={ready} next="/admin/api" why="To make a key, confirm it is you." />}</Card>
      <Card title="Keys and connected assistants"><KeyTable rows={d.rows} showWho /></Card>
    </>
  );
}
