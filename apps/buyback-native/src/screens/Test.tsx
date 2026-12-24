import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { testToken, type SelfTest } from '../api';
import { api } from '../session';
import { Button, Field, H1, Note, P, Screen, Skeleton } from '../ui';
import { Walk } from './Walk';
import { sendShot } from './seller/Capture';

/** The seller's phone check. It opens from the link on the sale page (or by pasting the link here); the link is the only key. */
export function Test({ initial }: { initial: string | null }) {
  const [token, setToken] = useState<string | null>(initial); const [text, setText] = useState('');
  const [t, setT] = useState<SelfTest | null>(null); const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState(false);
  useEffect(() => { setToken(initial); }, [initial]);
  useEffect(() => { if (!token) return; setErr(null); api.selfTest(token).then((r) => (r.ok ? setT(r.data) : setErr(r.error))); }, [token]);
  if (!token) {
    return (
      <Screen>
        <H1>Test my phone</H1>
        <P>Open the test link from your sale page or your email, or paste it here. It takes a few minutes.</P>
        <Field label="Test link" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} />
        {err ? <Note kind="bad">{err}</Note> : null}
        <Button title="Open the test" disabled={!text.trim()} onPress={() => { const k = testToken(text.trim()) ?? (/^[0-9a-f]{32}$/.test(text.trim()) ? text.trim() : null); if (k) setToken(k); else setErr('That is not a BuyBack test link.'); }} />
      </Screen>
    );
  }
  if (err) return <Screen><Note kind="bad">{err}</Note><Button kind="quiet" title="Try another link" onPress={() => { setToken(null); setT(null); }} /></Screen>;
  if (!t) return <Screen><Skeleton lines={3} /></Screen>;
  if (sent || t.status !== 'open') return <Screen><H1>{sent ? 'Thank you' : 'This test is finished'}</H1><P>Your results are with us. We will email you what happens next.</P></Screen>;
  return (
    <Walk items={t.items} results={t.results} shot={(item, uri) => sendShot(uri, item, token)}
      save={async (m) => { const r = await api.selfAnswer(token, m); return r.ok ? null : r.error; }}
      finish={async () => { const r = await api.selfFinish(token); if (r.ok) setSent(true); return r.ok ? null : r.error; }} />
  );
}
