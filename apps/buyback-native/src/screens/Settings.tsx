import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api, biometricOn, clearAll, setBiometric } from '../session';
import { useMe } from '../auth';
import { useNav } from '../nav';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, H2, Note, Row, Screen, useTheme } from '../ui';
import { space } from '../theme';
import type { ScreenProps } from './types';
import { thisToken } from './staff/ops/token';

/** Where each staff tool lives, and who may open it (the website shows the same pages to the same roles; the database checks again). */
const TOOLS: Array<{ to: string; label: string; detail: string; roles: string[] }> = [
  { to: '/staff/alerts', label: 'Alerts', detail: 'New leads, unclaimed leads, hot visitors and site checks.', roles: ['intake', 'finance', 'sales', 'admin'] },
  { to: '/staff/data-checks', label: 'Data checks', detail: 'Details missing or not matching on sellers and sales.', roles: ['intake', 'finance', 'sales', 'admin'] },
  { to: '/staff/agents', label: 'Agents', detail: 'Ask the assistant of your role, and see what it did.', roles: ['intake', 'finance', 'sales', 'admin'] },
  { to: '/staff/identity', label: 'ID checks', detail: 'Compare the ID with the name on the bill of sale.', roles: ['finance', 'admin'] },
  { to: '/staff/risk', label: 'Risk', detail: 'Devices held after their IMEI check.', roles: ['finance', 'admin'] },
  { to: '/staff/accounting', label: 'Accounting', detail: "BuyBack's own books.", roles: ['finance', 'admin'] },
  { to: '/staff/commissions', label: 'Commissions', detail: 'An amount for every paid device on the sales you own.', roles: ['sales', 'admin'] },
  { to: '/staff/reviews', label: 'Reviews and bonus codes', detail: 'Publish reviews from paid sellers and make bonus codes.', roles: ['sales', 'admin'] },
  { to: '/staff/shop', label: 'Shop', detail: 'Devices for sale on the public shop.', roles: ['intake', 'sales', 'admin'] },
  { to: '/staff/connect', label: 'Connect an assistant', detail: 'An assistant that works as you, and what you connected.', roles: ['intake', 'finance', 'sales', 'admin'] }
];
export const toolsFor = (roles: string[]) => TOOLS.filter((t) => t.roles.some((r) => roles.includes(r)));

/** The app's settings: staff tools, help and legal pages (native screens), phone alerts, Face ID or fingerprint unlock, and disconnecting this phone. Shown from the More or Settings tab. */
export function Settings(_: Partial<ScreenProps>) {
  const { c } = useTheme(); const { open } = useNav(); const { roles, refresh } = useMe();
  const staff = roles.some((r) => ['intake', 'finance', 'sales', 'admin'].includes(r));
  const [bio, setBio] = useState(false); const [alerts, setAlerts] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    biometricOn().then(setBio).catch(() => {});
    if (staff) thisToken().then((t) => (t ? api.get<{ this_device: boolean }>('staff', `/staff/ops/push-state?token=${encodeURIComponent(t)}`) : null)).then((r) => { if (r?.ok) setAlerts(r.data.this_device); }).catch(() => {});
  }, [staff]);
  const switchRow = (label: string, value: boolean, on: (v: boolean) => void) => (
    <Card><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
      <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{label}</Text><Switch value={value} onValueChange={on} accessibilityLabel={label} />
    </View></Card>
  );
  return (
    <Screen>
      <H1>Settings</H1>
      {staff ? <><H2>Staff tools</H2><Card>{toolsFor(roles).map((t) => <Row key={t.to} title={t.label} detail={t.detail} onPress={() => open(t.to)} />)}</Card></> : null}
      {staff ? switchRow('Phone alerts for new sales and returns', alerts, async (v) => { if (v) { const r = await turnOnAlerts(); setMsg(r.message); setAlerts(r.ok); } else { await turnOffAlerts(); setAlerts(false); } }) : null}
      {staff ? switchRow('Unlock with Face ID or fingerprint', bio, async (v) => { if (await setBiometric(v)) setBio(v); else setMsg('Face ID or a fingerprint is not set up on this phone.'); }) : null}
      <H2>Help and legal</H2>
      <Card>
        <Row title="Help" onPress={() => open('/contact')} />
        <Row title="Privacy" onPress={() => open('/privacy')} />
        <Row title="Terms" onPress={() => open('/terms')} />
      </Card>
      {msg ? <Note kind="warn">{msg}</Note> : null}
      {!staff ? <Button kind="quiet" title="Staff sign-in" onPress={() => open('/staff/connect')} /> : null}
      {staff ? <Button title="Disconnect this phone" busy={busy} onPress={async () => { setBusy(true); try { await turnOffAlerts(); } catch { /* the key is removed anyway */ } await clearAll(); await refresh(); setBusy(false); }} /> : null}
    </Screen>
  );
}
