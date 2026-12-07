import { useCallback, useEffect, useState } from 'react';
import { type IntakeTest } from '../api';
import { api } from '../session';
import { Button, H1, Note, P, Screen, Skeleton } from '../ui';
import { Walk } from './Walk';

/** The intake checklist for one device: start it, answer each check, finish. The database says who may (Intake and Admins). */
export function Checklist({ device, finished }: { device: string; finished: () => void }) {
  const [t, setT] = useState<IntakeTest | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await api.test(device); if (r.ok) { setT(r.data); setErr(null); } else setErr(r.error); }, [device]);
  useEffect(() => { load(); }, [load]);
  if (err && !t) return <Screen><Note kind="bad">{err}</Note></Screen>;
  if (!t) return <Screen><Skeleton lines={3} /></Screen>;
  if (!t.run) {
    return (
      <Screen>
        <H1>Device {t.device.n}: {t.device.model_name}</H1>
        <P quiet>Quoted as {t.device.quoted}. Start the checklist when the device is on the bench.</P>
        {err ? <Note kind="bad">{err}</Note> : null}
        <Button title="Start the checklist" busy={busy} onPress={async () => { setBusy(true); const r = await api.testStart(device); setBusy(false); if (r.ok) load(); else setErr(r.error); }} />
      </Screen>
    );
  }
  if (t.run.status === 'done') return <Screen><H1>Checklist finished</H1><P quiet>The grade is on the sale page of the site.</P></Screen>;
  return (
    <Walk who="staff" items={t.items} results={t.results} finishLabel="Finish the checklist"
      save={async (m) => { const r = await api.testSave(device, m); return r.ok ? null : r.error; }}
      finish={async () => { const r = await api.testFinish(device); if (r.ok) finished(); return r.ok ? null : r.error; }} />
  );
}
