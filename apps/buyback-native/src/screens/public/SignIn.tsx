import { useState } from 'react';
import { isKey } from '../../api';
import { api, saveKey, clearAll } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, Field, H1, Note, P, Screen } from '../../ui';

/** Staff sign-in. On the site staff go through the Almash hub; in the app a staff member pastes the phone key an Admin made. Sellers need no account. */
export function SignIn() {
  const { refresh } = useMe(); const { open, back, depth } = useNav();
  const [key, setKey] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <H1>Staff sign-in</H1>
      <P>Staff sign in with a phone key from an Admin, with two-step sign-in on the site. Paste it here once; it stays on this phone.</P>
      <Field label="Phone key" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Sign in" busy={busy} disabled={!key.trim()} onPress={async () => {
        if (!isKey(key)) return setErr('That does not look like a phone key. It starts with bbk_.');
        setBusy(true); await saveKey(key);
        const r = await api.get('staff', '/staff/me'); setBusy(false);
        if (!r.ok) { await clearAll(); return setErr(r.code === 'auth' ? 'That key was not accepted. Ask an Admin for a new one.' : r.error); }
        await refresh(); if (depth > 0) back();
      }} />
      <P quiet>Selling a device? No account needed.</P>
      <Button kind="quiet" title="Get a quote" onPress={() => open('/')} />
    </Screen>
  );
}
