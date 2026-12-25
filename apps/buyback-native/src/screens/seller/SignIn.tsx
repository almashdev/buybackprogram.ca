import { useEffect, useRef, useState } from 'react';
import Constants from 'expo-constants';
import * as Google from 'expo-auth-session/providers/google';
import { api, saveSeller } from '../../session';
import { almash } from '../../almash';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, Field, H1, P, Reveal, Screen } from '../../ui';
import { Msg, Section, useDo } from './kit';

const gx = (Constants.expoConfig?.extra ?? {}) as { googleIos?: string; googleAndroid?: string };

/** Seller sign-in, with the site's words: password, an emailed link (also how a forgotten password is replaced), a text code
 *  when the site has it on, and Google (the system sign-in sheet) or an Almash account (the phone's browser), never a web view, when the server has them on. */
export function SignIn({ next }: { next?: string }) {
  const { refresh } = useMe(); const { open } = useNav();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(''); const [code, setCode] = useState('');
  const [hasPhone, setHasPhone] = useState(false); const [hasGoogle, setHasGoogle] = useState(false); const [hasAlmash, setHasAlmash] = useState(false);
  const pw = useDo(), lk = useDo(), rs = useDo(), ps = useDo(), pv = useDo();
  useEffect(() => { api.get<{ phone: boolean; google?: boolean; almash?: boolean }>('public', '/seller/methods').then((r) => { setHasPhone(r.ok && r.data.phone); setHasGoogle(r.ok && !!r.data.google && !!(gx.googleIos || gx.googleAndroid)); setHasAlmash(r.ok && !!r.data.almash); }); }, []);
  const onward = () => { if (next && next.startsWith('/') && !next.startsWith('//')) open(next); };
  const done = async (t: { token: string } | null) => { if (!t) return; await saveSeller(t.token); await refresh(); onward(); };
  return (
    <Screen>
      <Reveal><H1>Sign in to your account</H1><P quiet>See your sales, answer an offer and follow your payout.</P></Reveal>
      {hasGoogle ? <GoogleButton done={done} /> : null}
      {hasAlmash ? <AlmashButton done={onward} /> : null}
      <Section i={1}>
        <Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="username" textContentType="username" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
        <Button title="Sign in" busy={pw.busy} disabled={!email.trim() || !password} onPress={async () => done(await pw.run(() => api.post<{ token: string }>('public', '/seller/sign-in', { email, password })))} />
        <Msg m={pw.msg} />
      </Section>
      <Section i={2} title="No password, or forgot it?">
        <P quiet>We email you a link that signs you in. It works for 30 minutes.</P>
        <Button kind="quiet" title="Email me a sign-in link" busy={lk.busy} disabled={!email.trim()} onPress={async () => { await lk.run(() => api.post<{ message: string }>('public', '/seller/link/request', { email, purpose: 'sign_in' }), (d) => d.message); }} />
        <Msg m={lk.msg} />
        <Button kind="quiet" title="Email me a link to choose a new password" busy={rs.busy} disabled={!email.trim()} onPress={async () => { await rs.run(() => api.post<{ message: string }>('public', '/seller/link/request', { email, purpose: 'reset' }), (d) => d.message); }} />
        <Msg m={rs.msg} />
      </Section>
      {hasPhone ? (
        <Section i={3} title="Sign in with a code by text">
          <P quiet>For the mobile number you saved under Profile. The code works for a few minutes.</P>
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Button kind="quiet" title="Text me a code" busy={ps.busy} disabled={!phone.trim()} onPress={async () => { await ps.run(() => api.post<{ message: string }>('public', '/seller/phone/start', { phone }), (d) => d.message); }} />
          <Msg m={ps.msg} />
          <Field label="Six-digit code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} />
          <Button title="Sign in with the code" busy={pv.busy} disabled={!phone.trim() || code.length !== 6} onPress={async () => done(await pv.run(() => api.post<{ token: string }>('public', '/seller/phone/verify', { phone, code })))} />
          <Msg m={pv.msg} />
        </Section>
      ) : null}
      <P quiet>An account is made for you when you accept an offer. Have a private link from one of our emails? It opens your sale without signing in.</P>
      <Button kind="quiet" title="Get a quote" onPress={() => open('/#estimator')} />
    </Screen>
  );
}

/** "Continue with your Almash account" (REQ-114): the phone's browser signs the person in and comes back by the app link (src/almash.ts). */
function AlmashButton({ done }: { done: () => void }) {
  const [bad, setBad] = useState<string | null>(null); const next = useRef(done); next.current = done;
  useEffect(() => almash.on((r) => { if (r.ok) next.current(); else setBad(r.message); }), []);
  return (
    <Section i={0}>
      <Button kind="quiet" title="Continue with your Almash account" onPress={async () => { setBad(null); await almash.start().catch(() => setBad('Your browser did not open. Try again.')); }} />
      <Msg m={bad ? { ok: false, text: bad } : null} />
    </Section>
  );
}

/** "Continue with Google": the system sign-in sheet gives an ID token; the server checks it and answers with our session. */
function GoogleButton({ done }: { done: (t: { token: string } | null) => Promise<void> }) {
  const [request, response, prompt] = Google.useIdTokenAuthRequest({ iosClientId: gx.googleIos, androidClientId: gx.googleAndroid });
  const g = useDo();
  useEffect(() => {
    if (response?.type !== 'success') return;
    const id = response.params.id_token;
    if (id) void g.run(() => api.post<{ token: string }>('public', '/seller/google', { id_token: id })).then(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);
  return (
    <Section i={0}>
      <Button title="Continue with Google" busy={g.busy} disabled={!request} onPress={() => { void prompt(); }} />
      {response?.type === 'error' ? <Msg m={{ ok: false, text: 'Sign-in with Google did not finish. Try again.' }} /> : null}
      <Msg m={g.msg} />
    </Section>
  );
}
