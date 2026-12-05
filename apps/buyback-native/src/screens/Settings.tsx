import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import type { Meta } from '../api';
import { biometricOn, setBiometric } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, Screen, useTheme } from '../ui';
import { space } from '../theme';

/** Help and legal links; for staff, unlock with Face ID or fingerprint and disconnecting this phone. */
export function Settings({ meta, staff, disconnect, connect }: { meta: Meta | null; staff: boolean; disconnect: () => Promise<void>; connect?: () => void }) {
  const { c } = useTheme();
  const [bio, setBio] = useState(false); const [alerts, setAlerts] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { biometricOn().then(setBio); }, []);
  const site = meta?.site ?? 'https://buybackprogram.ca';
  return (
    <ScrollView><Screen>
      <H1>Settings</H1>
      {staff ? (
        <Card><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Phone alerts for new sales and returns</Text>
          <Switch value={alerts} onValueChange={async (v) => { if (v) { const r = await turnOnAlerts(); setMsg(r.message); setAlerts(r.ok); } else { await turnOffAlerts(); setAlerts(false); } }} accessibilityLabel="Phone alerts" />
        </View></Card>
      ) : null}
      {staff ? (
        <Card><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock with Face ID or fingerprint</Text>
          <Switch value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); else setMsg('Face ID or a fingerprint is not set up on this phone.'); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
        </View></Card>
      ) : null}
      <Card>
        <Button kind="quiet" title="Help" onPress={() => Linking.openURL(meta?.help ?? `${site}/contact`)} />
        <Button kind="quiet" title="Privacy" onPress={() => Linking.openURL(meta?.privacy ?? `${site}/privacy`)} />
        <Button kind="quiet" title="Terms" onPress={() => Linking.openURL(meta?.terms ?? `${site}/terms`)} />
        <Button kind="quiet" title="My sale or account on the site" onPress={() => Linking.openURL(meta?.account ?? `${site}/account/sign-in`)} />
      </Card>
      {msg ? <Note kind="warn">{msg}</Note> : null}
      {!staff && connect ? <Button kind="quiet" title="Staff sign-in" onPress={connect} /> : null}
      {staff ? <Button title="Disconnect this phone" busy={busy} onPress={async () => { setBusy(true); await disconnect(); }} /> : null}
    </Screen></ScrollView>
  );
}
