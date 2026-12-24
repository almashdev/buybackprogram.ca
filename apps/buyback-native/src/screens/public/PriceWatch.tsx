import { useState } from 'react';
import { View } from 'react-native';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { api } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, Field, Note, P, success } from '../../ui';
import { Check, Pick } from '../seller/kit';
import { space } from '../../theme';

export interface WatchDevice { model: string; name: string; storages: string[] }
/** "Tell me when this price goes up" (the site's PriceWatch): device, storage, condition, email, and the words agreed to. A signed-in seller also gets it as a phone alert. */
export function PriceWatch({ devices, conditions, start, agree, path }: { devices: WatchDevice[]; conditions: Array<{ id: string; label: string }>; start?: { model?: string; storage?: string | null; condition?: string | null }; agree: string; path: string }) {
  const me = useMe(); const { open } = useNav(); const seller = me.roles.includes('seller');
  const [model, setModel] = useState(start?.model ?? devices[0]?.model ?? ''); const d = devices.find((x) => x.model === model) ?? devices[0];
  const [storage, setStorage] = useState(start?.storage ?? d?.storages[0] ?? ''); const [cond, setCond] = useState(start?.condition ?? 'good');
  const [email, setEmail] = useState(''); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false); const [done, setDone] = useState(''); const [err, setErr] = useState('');
  if (!d?.storages.length) return null;
  const send = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) return setErr('Enter your email address.');
    if (!ok) return setErr('Tick the box so we may email you about this price.');
    setBusy(true); setErr('');
    const r = await api.post<{ message: string }>('public', '/price-watch', { email, model: d.model, storage, condition: cond, path });
    setBusy(false);
    if (r.ok) { success(); setDone(r.data.message); } else setErr(r.error);
  };
  if (done) return <View accessibilityLiveRegion="polite" style={{ gap: space.s }}><Note kind="ok">{done}</Note>{seller ? <Button kind="quiet" title="See your price alerts" onPress={() => open('/account')} /> : null}<Button kind="quiet" title="Watch another price" onPress={() => setDone('')} /></View>;
  return (
    <View style={{ gap: space.m }}>
      {devices.length > 1 ? <Pick label="Device" value={d.model} options={devices.map((x) => ({ value: x.model, label: x.name }))} onChange={(v) => { setModel(v); setStorage(devices.find((x) => x.model === v)?.storages[0] ?? ''); }} /> : null}
      <Pick label="Storage" value={storage} options={d.storages.map((s) => ({ value: s, label: s }))} onChange={setStorage} />
      <Pick label="Condition" value={cond} options={conditions.map((c) => ({ value: c.id, label: c.label }))} onChange={setCond} />
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />
      {isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Check on={ok} set={setOk}>{agree}</Check>
      {seller ? <P quiet>Use the email address of your account to get it as a phone alert too.</P> : null}
      {err ? <View accessibilityLiveRegion="polite"><Note kind="bad">{err}</Note></View> : null}
      <Button kind="quiet" title={busy ? 'Saving' : 'Tell me when it goes up'} busy={busy} onPress={send} />
    </View>
  );
}
