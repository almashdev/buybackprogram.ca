import { useState } from 'react';
import { View } from 'react-native';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { api } from '../../session';
import { Button, Field, Note, P, success } from '../../ui';
import { Check } from '../seller/kit';
import { space } from '../../theme';
import { tickKind, type Kinds } from './pub';

/** "Tell me about new devices" on the shop screens (the site's ShopNews): kinds, email, and the words agreed to. */
export function ShopNews({ kinds, start, agree, path }: { kinds: Array<{ code: string; label: string }>; start: string | null; agree: string; path: string }) {
  const [picked, setPicked] = useState<Kinds>(start ? [start] : 'all');
  const [email, setEmail] = useState(''); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false); const [done, setDone] = useState(''); const [err, setErr] = useState('');
  const send = async () => {
    const missing = [...(picked !== 'all' && !picked.length ? ['Choose at least one kind of device.'] : []), ...(/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim()) ? [] : ['Enter your email address.']), ...(ok ? [] : ['Tick the box so we may email you.'])];
    if (missing.length) return setErr(missing.join(' '));
    setBusy(true); setErr('');
    const r = await api.post<{ message: string }>('public', '/shop-news', { email, kinds: picked, path });
    setBusy(false);
    if (r.ok) { success(); setDone(r.data.message); } else setErr(r.error);
  };
  if (done) return <View accessibilityLiveRegion="polite"><Note kind="ok">{done}</Note></View>;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ gap: space.s }}><P>Which devices?</P>
        {[{ code: 'all', label: 'Every kind' }, ...kinds].map((k) => <Check key={k.code} on={k.code === 'all' ? picked === 'all' : picked !== 'all' && picked.includes(k.code)} set={() => setPicked((p) => tickKind(p, k.code))}>{k.label}</Check>)}</View>
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />
      {isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Check on={ok} set={setOk}>{agree}</Check>
      {err ? <View accessibilityLiveRegion="polite"><Note kind="bad">{err}</Note></View> : null}
      <Button kind="quiet" title={busy ? 'Saving' : 'Email me what is new'} busy={busy} onPress={send} />
    </View>
  );
}
