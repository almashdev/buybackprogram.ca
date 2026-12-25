import { useCallback, useEffect, useState } from 'react';
import { words, type Sale as S } from '../api';
import { api } from '../session';
import { useNav, useReturn } from '../nav';
import { Button, Card, Empty, H1, P, Screen, Skeleton } from '../ui';
import type { ScreenProps } from './types';

/** /staff/sales/[id] on an Intake phone: the sale's devices. No seller name, contact or payout details here: those stay on the website. */
export function Sale({ params }: ScreenProps) {
  const { open } = useNav(); const id = params.id ?? '';
  const [s, setS] = useState<S | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null);
  const load = useCallback(async () => { const r = await api.sale(id); if (r.ok) { setS(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' }); }, [id]);
  useEffect(() => { load(); }, [load]);
  useReturn(() => { load(); });
  if (err && !s) return <Screen><Empty title={err.offline ? 'You are offline' : 'This did not load'} body={err.text} /><Button title="Try again" onPress={load} /></Screen>;
  if (!s) return <Screen><Skeleton lines={3} /></Screen>;
  return (
    <Screen>
      <H1>{s.code}</H1>
      <P quiet>{words(s.status)}{s.title ? ` · ${s.title}` : ''}</P>
      {s.devices.length === 0 ? <Empty title="No devices yet" body="This sale has no devices to check." /> : null}
      {s.devices.map((d) => (
        <Card key={d.id}>
          <P>Device {d.n}: {[d.model_name, d.storage].filter(Boolean).join(' ')}</P>
          <P quiet>{d.imei ? `IMEI ${d.imei}` : 'No IMEI yet'}</P>
          <Button title="Intake checklist" onPress={() => open(`/staff/sales/${s.id}/test/${d.id}`)} />
        </Card>
      ))}
    </Screen>
  );
}
