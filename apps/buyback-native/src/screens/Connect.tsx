import { useState } from 'react';
import { ScrollView } from 'react-native';
import { isKey } from '../api';
import { api, saveKey, clearAll } from '../session';
import { Button, Field, H1, Note, P, Screen } from '../ui';

/** Intake staff connect this phone with a phone key from an Admin (Access, then Phone keys). The key is checked, then kept in the Keychain. */
export function Connect({ done }: { done: () => void }) {
  const [key, setKey] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <ScrollView><Screen>
      <H1>Staff sign-in</H1>
      <P>Ask an Admin for a phone key. Paste it here once; it stays on this phone.</P>
      <Field label="Phone key" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Connect this phone" busy={busy} disabled={!key.trim()} onPress={async () => {
        if (!isKey(key)) return setErr('That does not look like a phone key. It starts with bbk_.');
        setBusy(true); await saveKey(key);
        const r = await api.board(); setBusy(false);
        if (!r.ok) { await clearAll(); return setErr(r.code === 'auth' ? 'That key was not accepted. Ask an Admin for a new one.' : r.error); }
        done();
      }} />
    </Screen></ScrollView>
  );
}
