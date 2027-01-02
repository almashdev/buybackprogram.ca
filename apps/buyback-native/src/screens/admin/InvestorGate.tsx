import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { Button, Field, H1, Note, P, Screen, Skeleton } from '../../ui';
import { space } from '../../theme';
import { api } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { PageView } from './PageView';
import { clearInvestor, getInvestorToken, saveInvestorToken } from './investorSession';
import type { AdminPage } from './model';

// The investor portal in the app. Same words as the site's sign-in: an email asks for a one-time link; the link (pasted here,
// or opened from the email) starts the session. No password, and nothing here is a web page.
const BUSINESS = 'BuyBack Program';

export function InvestorSignInView({ onDone, prefill }: { onDone: () => void; prefill?: string }) {
  const [email, setEmail] = useState(''); const [link, setLink] = useState(prefill ?? '');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const send = async () => {
    setBusy(true); setMsg(null);
    const r = await api.post<{ message: string }>('public', '/investor/sign-in', { email });
    setBusy(false); setMsg(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
  };
  const enter = async () => {
    setBusy(true); setMsg(null);
    const r = await api.post<{ token: string }>('public', '/investor/session', { link });
    if (r.ok) { await saveInvestorToken(r.data.token); setBusy(false); onDone(); return; }
    setBusy(false); setMsg({ kind: 'bad', text: r.error });
  };
  // A link opened from the email arrives filled in and signs in once, at once.
  const auto = useRef(false);
  useEffect(() => { if (prefill && prefill.length >= 43 && !auto.current) { auto.current = true; enter(); } });
  return (
    <Screen>
      <H1>{`${BUSINESS} investor portal`}</H1>
      {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
      <Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={254} />
      <Button title="Email me a sign-in link" busy={busy} disabled={!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email.trim())} onPress={send} />
      <P quiet>No password: each sign-in is a one-time link sent to the address on your invitation.</P>
      <View style={{ height: space.m }} />
      <Field label="Paste the link from your email" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} />
      <Button title="Sign in" kind="quiet" busy={busy} disabled={link.trim().length < 43} onPress={enter} />
    </Screen>
  );
}

/** A signed-in investor page (home, documents, updates), or the sign-in when there is no session. */
export function InvestorPage({ pageKey }: { pageKey: 'home' | 'documents' | 'updates' }) {
  const { refresh } = useMe(); const { open, openPdf } = useNav();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => { getInvestorToken().then(setToken); }, []);
  const [bad, setBad] = useState(false);
  const load = useCallback(async () => {
    const t = await getInvestorToken();
    const r = await api.post<{ name: string; page: AdminPage }>('public', `/investor/page/${pageKey}`, { token: t });
    if (!r.ok && r.code === 'auth') { await clearInvestor().catch(() => {}); setBad(true); setToken(null); }
    return r.ok ? { ok: true as const, data: r.data.page } : r;
  }, [pageKey]);
  const openDoc = useCallback(async (item: string) => {
    const r = await api.post<{ url: string }>('public', '/investor/document', { token: await getInvestorToken(), item });
    if (!r.ok) return;
    // a PDF is the site's signed file address (opens in the native viewer); a deck link is the web page it names
    if (/^\/investor\/file\//.test(new URL(r.data.url).pathname)) openPdf(r.data.url, 'Investor document'); else Linking.openURL(r.data.url).catch(() => {});
  }, [openPdf]);
  const out = async () => { await clearInvestor(); setToken(null); refresh(); };
  if (token === undefined) return <Screen><Skeleton lines={4} /></Screen>;
  if (!token) return <>{bad ? <Screen><Note kind="bad">Sign in again. Your session ended.</Note></Screen> : null}<InvestorSignInView onDone={() => { setBad(false); getInvestorToken().then(setToken); refresh(); }} /></>;
  const footer: ReactNode = <><Button title="Choose your emails" kind="quiet" onPress={() => open('/investor/emails')} /><Button title="Sign out" kind="quiet" onPress={out} /></>;
  return <PageView load={load} openDoc={openDoc} footer={footer} run={async () => ({ ok: false, error: 'Nothing to change here.' })} />;
}
