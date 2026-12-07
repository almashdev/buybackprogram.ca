import { useState } from 'react';
import { isKey } from '../api';
import { api, saveKey } from '../session';
import { useMe } from '../auth';
import { useNav } from '../nav';
import { Button, Field, H1, Note, P, Screen } from '../ui';
import type { ScreenProps } from './types';
import { OpsPage } from './staff/ops/OpsPage';

/** /staff/connect. Signed out: staff sign in with a phone key from an Admin (Access, then Phone keys); the key is checked, then kept in the Keychain.
 *  Signed in: the website's page, Connect an assistant, with the keys you made and a button to turn one off. */
export function Connect(p: ScreenProps) {
  const { roles, refresh, ready } = useMe(); const { back } = useNav();
  const staff = roles.some((r) => ['intake', 'finance', 'sales', 'admin'].includes(r));
  const [key, setKey] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (ready && staff) return <OpsPage name="connect" query={p.query} />;
  return (
    <Screen>
      <H1>Staff sign-in</H1>
      <P>Ask an Admin for a phone key. Paste it here once; it stays on this phone.</P>
      <Field label="Phone key" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Connect this phone" busy={busy} disabled={!key.trim()} onPress={async () => {
        if (!isKey(key)) return setErr('That does not look like a phone key. It starts with bbk_.');
        setBusy(true); await saveKey(key);
        const r = await api.get<{ name: string | null; roles: string[] }>('staff', '/staff/me'); setBusy(false);
        if (!r.ok) { await saveKey(''); return setErr(r.code === 'auth' ? 'That key was not accepted. Ask an Admin for a new one.' : r.error); }
        setKey(''); await refresh(); back();
      }} />
    </Screen>
  );
}
