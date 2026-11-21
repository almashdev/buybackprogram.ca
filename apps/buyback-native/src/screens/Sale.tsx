import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { words, type Sale as S } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton } from '../ui';

/** One sale's devices. No seller name, contact or payout details here: those stay on the site. */
export function Sale({ id, openTest }: { id: string; openTest: (device: string) => void }) {
  const [s, setS] = useState<S | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.sale(id).then((r) => (r.ok ? setS(r.data) : setErr(r.error))); }, [id]);
  if (err) return <Screen><Note kind="bad">{err}</Note></Screen>;
  if (!s) return <Screen><Skeleton rows={3} /></Screen>;
  return (
    <ScrollView><Screen>
      <H1>{s.code}</H1>
      <P quiet>{words(s.status)}{s.title ? ` · ${s.title}` : ''}</P>
      {s.devices.map((d) => (
        <Card key={d.id}>
          <P>Device {d.n}: {[d.model_name, d.storage].filter(Boolean).join(' ')}</P>
          <P quiet>{d.imei ? `IMEI ${d.imei}` : 'No IMEI yet'}</P>
          <Button title="Intake checklist" onPress={() => openTest(d.id)} />
        </Card>
      ))}
    </Screen></ScrollView>
  );
}
