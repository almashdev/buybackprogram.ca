import { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { api, biometricOn, clearStaff, setBiometric } from '../session';
import { useMe } from '../auth';
import { useNav } from '../nav';
import { isStaff } from '../portals/menu';
import { ALERTS_NOT_OFF, ALERTS_OFF, turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, Group, H1, Note, P, Screen, useTheme } from '../ui';
import { space, type } from '../theme';
import { thisToken } from './staff/ops/token';

/** This app's own settings: alerts, Face ID or fingerprint, help and legal pages, and taking the staff key off this phone. A seller's alerts and account live under Account, Payout details. */
export function Settings() {
  const { c } = useTheme(); const { open } = useNav(); const { roles, refresh, staffName } = useMe();
  const staff = isStaff(roles), seller = roles.includes('seller');
  const [bio, setBio] = useState(false); const [alerts, setAlerts] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    biometricOn().then(setBio).catch(() => {});
    if (staff) thisToken().then((t) => (t ? api.get<{ this_device: boolean }>('staff', `/staff/ops/push-state?token=${encodeURIComponent(t)}`) : null)).then((r) => { if (r?.ok) setAlerts(r.data.this_device); }).catch(() => {});
  }, [staff]);
  const row = (label: string, value: boolean, on: (v: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
      <Text style={{ flex: 1, fontSize: type.body, color: c.text }}>{label}</Text><Switch style={{ alignSelf: 'center' }} value={value} onValueChange={on} accessibilityLabel={label} />
    </View>
  );
  const leave = async () => { setBusy(true); try { await turnOffAlerts(); } catch { /* the key is removed anyway */ } await clearStaff(); await refresh(); setBusy(false); };
  return (
    <Screen>
      <H1>App settings</H1>
      {staff || seller ? <Card>
        {staff ? row('Phone alerts for new work', alerts, async (v) => { if (v) { const r = await turnOnAlerts(); setMsg({ ok: r.ok, text: r.message }); setAlerts(r.ok); } else { const off = await turnOffAlerts(); setAlerts(!off); setMsg({ ok: off, text: off ? ALERTS_OFF : ALERTS_NOT_OFF }); } }) : null}
        {row('Unlock with Face ID or fingerprint', bio, async (v) => { if (await setBiometric(v)) { setBio(v); setMsg(null); } else setMsg({ ok: false, text: 'Face ID or a fingerprint is not set up on this phone.' }); })}
        {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      </Card> : <P quiet>Sign in under Account to turn on alerts and Face ID.</P>}
      {seller ? <Group title="Your account" items={[{ title: 'Payout details, alerts and password', icon: 'user', onPress: () => open('/account/profile') }, { title: 'Delete my account', icon: 'close', detail: 'At the end of the same page', onPress: () => open('/account/profile') }]} /> : null}
      <Group title="Help and legal" items={[{ title: 'Chat with us', icon: 'chat', onPress: () => open('/app/chat') }, { title: 'Contact', icon: 'phone', onPress: () => open('/contact') }, { title: 'Privacy policy', icon: 'shield', onPress: () => open('/privacy') }, { title: 'Terms of use', icon: 'doc', onPress: () => open('/terms') }]} />
      {staff ? <><P quiet>{`Signed in to the staff tools${staffName ? ` as ${staffName}` : ''}.`}</P>
        <Button kind="quiet" title="Sign out of the staff tools" busy={busy} onPress={() => { Alert.alert('Sign out of the staff tools?', 'This phone forgets its key. To come back, make a new one on the website: Help, My account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: leave }]); }} /></> : null}
    </Screen>
  );
}
