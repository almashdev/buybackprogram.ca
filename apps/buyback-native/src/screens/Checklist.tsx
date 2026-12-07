import { useCallback, useEffect, useState } from 'react';
import { type IntakeTest } from '../api';
import { api } from '../session';
import { useNav } from '../nav';
import { Button, Empty, H1, Note, P, Screen, Skeleton } from '../ui';
import type { ScreenProps } from './types';
import { Walk } from './Walk';

/** /staff/sales/[id]/test/[device]: the intake checklist for one device: start it, answer each check, finish. The database says who may (Intake and Admins). */
export function Checklist({ params }: ScreenProps) {
  const { back } = useNav(); const device = params.device ?? '';
  const [t, setT] = useState<IntakeTest | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await api.test(device); if (r.ok) { setT(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' }); }, [device]);
  useEffect(() => { load(); }, [load]);
  if (err && !t) return <Screen><Empty title={err.offline ? 'You are offline' : 'This did not load'} body={err.text} /><Button title="Try again" onPress={load} /></Screen>;
  if (!t) return <Screen><Skeleton lines={3} /></Screen>;
  if (!t.run) {
    return (
      <Screen>
        <H1>Device {t.device.n}: {t.device.model_name}</H1>
        <P quiet>Quoted as {t.device.quoted}. Start the checklist when the device is on the bench.</P>
        {err ? <Note kind="bad">{err.text}</Note> : null}
        <Button title="Start the checklist" busy={busy} onPress={async () => { setBusy(true); const r = await api.testStart(device); setBusy(false); if (r.ok) load(); else setErr({ text: r.error, offline: r.code === 'offline' }); }} />
      </Screen>
    );
  }
  if (t.run.status === 'done') return <Screen><H1>Checklist finished</H1><P quiet>The grade is on the sale page.</P><Button kind="quiet" title="Back to the sale" onPress={back} /></Screen>;
  return (
    <Walk who="staff" items={t.items} results={t.results} finishLabel="Finish the checklist"
      save={async (m) => { const r = await api.testSave(device, m); return r.ok ? null : r.error; }}
      finish={async () => { const r = await api.testFinish(device); if (r.ok) back(); return r.ok ? null : r.error; }} />
  );
}
