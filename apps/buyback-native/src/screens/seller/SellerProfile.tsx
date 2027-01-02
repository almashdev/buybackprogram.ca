import { useCallback, useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { api, biometricOn, clearSeller, saveSeller, setBiometric } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { ALERTS_NOT_OFF, ALERTS_OFF, turnOffAlerts, turnOnAlerts, refreshAlerts } from '../../push';
import { thisToken } from '../staff/ops/token';
import { Button, Card, Field, H1, H2, Note, P, Reveal, Screen, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { Gate } from './Gate';
import { Async, Msg, Pick, Section, useDo, useLoad } from './kit';
import type { ProfileVM } from './types';

/** /account/profile: payout details, direct deposit, password, and deleting the account, with the site's words. */
export function SellerProfile({ path }: ScreenProps) { return <Gate path={path}><Body /></Gate>; }

function Body() {
  const { c } = useTheme(); const me = useMe();
  const st = useLoad(() => api.get<ProfileVM>('seller', '/seller/profile'), []);
  return (
    <Screen>
      <Reveal><H1>Payout details and password</H1></Reveal>
      <Async st={st}>{(p) => (<>
        {p.name === undefined ? null : <Name was={p.name} done={st.reload} />}
        <Payout p={p} />
        {p.show_bank ? <Bank p={p} done={st.reload} /> : null}
        <Pass p={p} done={st.reload} />
        <Unlock />
        <Emails />
        <Alerts />
        <Section title="Delete your account" i={5}>
          <P quiet>This removes your name, contact details, payout details and photos. Records of completed sales are kept without them, as the law requires. An account with a sale in progress cannot be deleted yet.</P>
          <Delete onDone={async () => { await clearSeller(); await me.refresh(); }} />
        </Section>
        <Text style={{ color: c.text2, fontSize: 13 }}>{`Signed in as ${p.email}.`}</Text>
      </>)}</Async>
    </Screen>
  );
}

/** The seller corrects their own name (0179). An older site sends no name, and the card stays away. */
function Name({ was, done }: { was: string; done: () => Promise<unknown> }) {
  const [name, setName] = useState(was); const d = useDo();
  return (
    <Section title="Your name" i={1}>
      <Field label="First and last name, as on your ID" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
      <Button kind="quiet" title="Save my name" busy={d.busy} disabled={!name.trim()} onPress={async () => { if (await d.run(() => api.post<{ message: string }>('seller', '/seller/name', { name }), (x) => x.message)) await done(); }} />
      <Msg m={d.msg} />
      <P quiet>It has to match your photo ID and your signature. After a change we look at your ID again before we pay you, and may ask you to sign again.</P>
    </Section>
  );
}

function Payout({ p }: { p: ProfileVM }) {
  const [method, setMethod] = useState(p.payout_method); const [detail, setDetail] = useState(p.payout_detail); const [phone, setPhone] = useState(p.phone); const d = useDo();
  return (
    <Section title="How you are paid" i={1}>
      <Pick label="Payout method" value={method} options={p.methods.map((m) => ({ value: m.id, label: m.label }))} onChange={setMethod} />
      <Field label={p.methods.some((m) => m.id === 'crypto') ? 'Email address for an e-Transfer (or the wallet address for crypto)' : 'Email address for the e-Transfer'} value={detail} onChangeText={setDetail} autoCapitalize="none" maxLength={160} />
      <Field label="Mobile number (optional, for a text when something needs your answer soon)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20} />
      <Button title="Save payout details" busy={d.busy} onPress={async () => { await d.run(() => api.post('seller', '/seller/profile', { payout_method: method, payout_detail: detail, phone }), () => 'Saved.'); }} />
      <Msg m={d.msg} />
      <P quiet>When payout details change we email you, and any payout in progress is checked again before it is sent.</P>
    </Section>
  );
}

function Bank({ p, done }: { p: ProfileVM; done: () => Promise<unknown> }) {
  const [holder, setHolder] = useState(''); const [inst, setInst] = useState(''); const [transit, setTransit] = useState(''); const [acct, setAcct] = useState(''); const d = useDo();
  return (
    <Section title="Direct deposit to your bank account" i={2}>
      {p.bank_line ? <P>{p.bank_line}</P> : null}
      <Field label="Name on the account" value={holder} onChangeText={setHolder} autoComplete="name" maxLength={120} />
      <Field label="Institution number" value={inst} onChangeText={(v) => setInst(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" maxLength={3} />
      <Field label="Transit number" value={transit} onChangeText={(v) => setTransit(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" maxLength={5} />
      <Field label="Account number" value={acct} onChangeText={(v) => setAcct(v.replace(/[^\d ]/g, '').slice(0, 15))} keyboardType="number-pad" autoComplete="off" maxLength={15} secureTextEntry />
      <Button title={p.has_bank ? 'Replace the bank account' : 'Save the bank account'} busy={d.busy} disabled={!holder.trim() || inst.length !== 3 || transit.length !== 5 || acct.replace(/\D/g, '').length < 7}
        onPress={async () => { const r = await d.run(() => api.post<{ message: string }>('seller', '/seller/bank', { holder, institution_no: inst, transit_no: transit, account_no: acct }), (x) => x.message); if (r) { setHolder(''); setInst(''); setTransit(''); setAcct(''); await done(); } }} />
      <Msg m={d.msg} />
      <P quiet>The numbers are on a void cheque or in your banking app. Saving makes direct deposit how you are paid. We keep the account number encrypted and only ever show its last four digits.</P>
    </Section>
  );
}

function Pass({ p, done }: { p: ProfileVM; done: () => Promise<unknown> }) {
  const [pw, setPw] = useState(''); const d = useDo();
  return (
    <Section title={p.has_password ? 'Change your password' : 'Choose a password'} i={3}>
      <Field label="New password (10 characters or more)" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <Button kind="quiet" title="Save password" busy={d.busy} disabled={pw.length < 10} onPress={async () => { const r = await d.run(() => api.post<{ token: string; message: string }>('seller', '/seller/password', { password: pw }), (x) => x.message); if (r) { await saveSeller(r.token, true); setPw(''); await done(); } }} />
      <Msg m={d.msg} />
    </Section>
  );
}

/** Face ID or fingerprint unlock for this phone (the site's "unlock" card in the store app). */
function Unlock() {
  const { c } = useTheme(); const [on, setOn] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { biometricOn().then(setOn); }, []);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ flex: 1, color: c.text, fontSize: 16 }}>Unlock with Face ID or fingerprint</Text>
        <Switch style={{ alignSelf: 'center' }} value={on} onValueChange={async (v) => { if (await setBiometric(v)) { setOn(v); setMsg(null); } else setMsg('Face ID or a fingerprint is not set up on this phone.'); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
      </View>
      {msg ? <Note kind="warn">{msg}</Note> : null}
    </Card>
  );
}

function Delete({ onDone }: { onDone: () => Promise<void> }) {
  const [word, setWord] = useState(''); const d = useDo();
  const go = async () => { if (await d.run(() => api.post('seller', '/seller/delete', { confirm: word }), () => 'Your account was deleted.')) await onDone(); };
  return (
    <>
      <Field label="Type the word delete to confirm" value={word} onChangeText={setWord} autoCapitalize="none" autoComplete="off" />
      <Button kind="quiet" title="Delete my account" busy={d.busy} disabled={word.trim().toLowerCase() !== 'delete'} onPress={() => { Alert.alert('Delete your account for good?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]); }} />
      <Msg m={d.msg} />
    </>
  );
}

function Emails() {
  const { open } = useNav();
  return <Card><H2>Emails and texts</H2><P quiet>Choose which emails and texts you get.</P><Button kind="quiet" title="Open your choices" onPress={() => open('/account/emails')} /></Card>;
}

interface PushState { all: string[]; topics: string[]; this_device: boolean; labels: Record<string, { label: string; hint: string }> }

/** The site's "alerts on this phone" card: turn on or off, choose the topics, send a test. */
function Alerts() {
  const { c } = useTheme();
  const [st, setSt] = useState<PushState | null>(null); const [err, setErr] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const t = await thisToken();
    const r = await api.get<PushState>('seller', `/seller/push/topics${t ? `?token=${encodeURIComponent(t)}` : ''}`);
    if (r.ok) { setSt(r.data); setErr(null); if (r.data.this_device) refreshAlerts('seller').catch(() => {}); } else setErr(r.error);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (err) return <Card><H2>Alerts on this phone</H2><Note kind="bad">{err}</Note><Button kind="quiet" title="Try again" onPress={load} /></Card>;
  if (!st) return null;
  const toggle = async (t: string, on: boolean) => {
    const next = on ? [...new Set([...st.topics, t])] : st.topics.filter((x) => x !== t);
    setSt({ ...st, topics: next });
    const r = await api.post('seller', '/seller/push/topics', { topics: next });
    if (!r.ok) setMsg(r.error);
  };
  return (
    <Card>
      <H2>Alerts on this phone</H2>
      {st.this_device ? (
        <>
          {st.all.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <View style={{ flex: 1 }}><Text style={{ color: c.text, fontWeight: '700' }}>{st.labels[t]?.label ?? t}</Text><P quiet>{st.labels[t]?.hint ?? ''}</P></View>
              <Switch style={{ alignSelf: 'center' }} value={st.topics.includes(t)} onValueChange={(v) => toggle(t, v)} accessibilityLabel={st.labels[t]?.label ?? t} />
            </View>
          ))}
          <Button kind="quiet" title="Send a test alert" busy={busy} onPress={async () => { setBusy(true); const r = await api.post('seller', '/seller/push/test', {}); setBusy(false); setMsg(r.ok ? 'A test alert is on its way.' : r.error); }} />
          <Button kind="quiet" title="Turn alerts off" busy={busy} onPress={async () => { setBusy(true); setMsg((await turnOffAlerts('seller')) ? ALERTS_OFF : ALERTS_NOT_OFF); await load(); setBusy(false); }} />
        </>
      ) : (
        <>
          <P>Get a notice on this phone the moment your offer is ready, your device arrives or your payout is sent.</P>
          <Button title="Turn alerts on" busy={busy} onPress={async () => { setBusy(true); const r = await turnOnAlerts('seller'); setMsg(r.message); await load(); setBusy(false); }} />
        </>
      )}
      {msg ? <Note kind="ok">{msg}</Note> : null}
    </Card>
  );
}
