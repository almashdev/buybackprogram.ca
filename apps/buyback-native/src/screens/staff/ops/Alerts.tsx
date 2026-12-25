import { useCallback, useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api } from '../../../session';
import { ALERTS_NOT_OFF, ALERTS_OFF, turnOffAlerts, turnOnAlerts } from '../../../push';
import { Button, Card, H2, Note, P, Skeleton, useTheme } from '../../../ui';
import { space } from '../../../theme';
import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';
import { thisToken } from './token';

interface PushState { all: string[]; topics: string[]; this_device: boolean; labels: Record<string, { label: string; hint: string }>; devices: Array<{ id: string; device: string; platform: string; this: boolean }> }

/** The website's alerts list, then "Alerts on this phone": turn on or off, the topics, a test alert. */
export function AlertsCard() {
  const { c } = useTheme();
  const [st, setSt] = useState<PushState | null>(null); const [err, setErr] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const t = await thisToken();
    const r = await api.get<PushState>('staff', `/staff/ops/push-state${t ? `?token=${encodeURIComponent(t)}` : ''}`);
    if (r.ok) { setSt(r.data); setErr(null); } else setErr(r.error);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (err) return <Card><H2>Alerts on this phone</H2><Note kind="bad">{err}</Note><Button kind="quiet" title="Try again" onPress={load} /></Card>;
  if (!st) return <Card><Skeleton lines={3} /></Card>;
  const toggle = async (t: string, on: boolean) => {
    const next = on ? [...new Set([...st.topics, t])] : st.topics.filter((x) => x !== t);
    setSt({ ...st, topics: next });
    const r = await api.post('staff', '/staff/ops/push-topics', { topics: next });
    if (!r.ok) setMsg(r.error);
  };
  return (
    <Card>
      <H2>Alerts on this phone</H2>
      {st.this_device ? (
        <>
          {st.all.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <View style={{ flex: 1 }}><Text style={{ color: c.text, fontWeight: '700' }}>{st.labels[t]?.label ?? t}</Text><P quiet>{st.labels[t]?.hint ?? ''}</P></View>
              <Switch style={{ alignSelf: 'center' }} value={st.topics.includes(t)} onValueChange={(v) => toggle(t, v)} accessibilityLabel={st.labels[t]?.label ?? t} />
            </View>
          ))}
          <Button kind="quiet" title="Send a test alert" busy={busy} onPress={async () => { setBusy(true); const r = await api.pushTest(); setBusy(false); setMsg(r.ok ? 'A test alert is on its way.' : r.error); }} />
          <Button kind="quiet" title="Turn alerts off" busy={busy} onPress={async () => { setBusy(true); setMsg((await turnOffAlerts()) ? ALERTS_OFF : ALERTS_NOT_OFF); await load(); setBusy(false); }} />
        </>
      ) : (
        <>
          <P>Get these alerts as a notice on this phone too, the moment they happen.</P>
          <Button title="Turn alerts on" busy={busy} onPress={async () => { setBusy(true); const r = await turnOnAlerts(); setMsg(r.message); await load(); setBusy(false); }} />
        </>
      )}
      {msg ? <Note kind="ok">{msg}</Note> : null}
    </Card>
  );
}

export function Alerts({ query }: ScreenProps) {
  return <OpsPage name="alerts" query={query} footer={<AlertsCard />} />;
}
