import { useState } from 'react';
import { Linking } from 'react-native';
import { isKey } from '../../api';
import { api, saveKey, clearStaff, SITE } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, Field, H1, Note, P, Screen } from '../../ui';

/** Staff sign-in. On the site staff go through the Almash hub; in the app a staff member pastes the phone key they made on the website (My account). Sellers need no account. */
export function SignIn() {
  const { refresh } = useMe(); const { open } = useNav();
  const [key, setKey] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <H1>Staff sign-in</H1>
      <P>Make your own phone key on the website: sign in, open Help, My account, and press Make my phone key. Paste it here once; it stays on this phone.</P>
      <Button kind="quiet" title="Open My account on the website" onPress={() => { Linking.openURL(`${SITE}/staff/account`).catch(() => {}); }} />
      <Field label="Phone key" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Sign in" busy={busy} disabled={!key.trim()} onPress={async () => {
        if (!isKey(key)) return setErr('That does not look like a phone key. It starts with bbk_.');
        setBusy(true); await saveKey(key);
        const r = await api.get('staff', '/staff/me'); setBusy(false);
        if (!r.ok) { await clearStaff(); return setErr(r.code === 'auth' ? 'That key was not accepted. Make a new one on the website: Help, My account.' : r.error); }
        setKey(''); open('/'); await refresh();
      }} />
      <P quiet>Selling a device? No account needed.</P>
      <Button kind="quiet" title="Get a quote" onPress={() => open('/')} />
    </Screen>
  );
}
