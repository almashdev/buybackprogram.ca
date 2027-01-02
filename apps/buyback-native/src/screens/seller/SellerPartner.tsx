import { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { useNav } from '../../nav';
import { api } from '../../session';
import { Button, H1, Note, P, Reveal, Screen, Sheet, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { ScreenProps } from '../types';
import { Async, Check, Field, Msg, Section, useDo, useLoad } from './kit';
import type { PartnerVM } from './types';

/** /partner/[token]: a referral partner's own page: link, requests, what is owed and paid, earnings, and the terms to sign. */
export function SellerPartner({ params }: ScreenProps) {
  const { c } = useTheme(); const { openPdf } = useNav(); const token = params.token ?? ''; const d = useDo(), [ending, setEnding] = useState(false);
  const act = async (body: Record<string, unknown>) => { const r = await d.run(() => api.post<{ message: string }>('public', `/seller/partner/${encodeURIComponent(token)}`, body), (x) => x.message); if (r) await st.reload(); };
  const st = useLoad(() => api.get<PartnerVM>('public', `/seller/partner/${encodeURIComponent(token)}`), [token]);
  return (
    <Screen>
      <Async st={st}>{(p) => (
        <>
          <Reveal><H1>{p.title}</H1></Reveal>
          {p.paused ? <Note kind="warn">{p.paused}</Note> : null}
          <Msg m={d.msg} />
          {p.terms?.sign ? <SignCard key={p.terms.sign.sha256} heading={p.terms.heading} t={p.terms.sign} agree={p.agree ?? ''} busy={d.busy} act={act} /> : null}
          <Section i={1} title="Your link">
            <Text selectable style={{ color: c.text, fontFamily: 'Courier' }}>{p.link}</Text>
            <P quiet>{p.link_text}</P>
            <Button kind="quiet" title="Share my link" onPress={() => { Share.share({ message: p.link }).catch(() => {}); }} />
          </Section>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {p.stats.map(([k, v]) => <View key={k} style={{ flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderColor: c.line, borderRadius: 16, backgroundColor: c.card, padding: space.m, alignItems: 'center' }}><Text style={{ color: c.text2, fontSize: type.small }}>{k}</Text><Text style={{ color: c.text, fontSize: type.h1, fontWeight: '700' }}>{v}</Text></View>)}
          </View>
          {p.statements?.length ? <Section i={2} title="Your statements">
            {p.statements.map((s) => <View key={s.title} style={{ gap: space.s, paddingBottom: space.m }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>{s.title}</Text><P quiet>{s.text}</P>
              {s.rows.map((r, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{r.left}</Text><Text style={{ color: c.text }}>{r.right}</Text></View>)}
              <Button kind="quiet" title={`Open the ${s.title} statement (PDF)`} onPress={() => openPdf(s.pdf, `Statement, ${s.title}`)} /></View>)}
          </Section> : null}
          <Section i={3} title="Earnings">
            {p.earnings.length ? p.earnings.map((e, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{e.left}</Text><Text style={{ color: c.text }}>{e.right}</Text></View>) : <P quiet>{p.empty}</P>}
          </Section>
          {p.terms?.copies.length ? <Section i={3} title="Signed terms">{p.terms.copies.map((x) => <View key={x.url} style={{ gap: space.xs }}><P>{x.line}</P><Button kind="quiet" title={x.label} onPress={() => openPdf(x.url, 'Partner program terms')} /></View>)}</Section> : null}
          {p.end ? <><Button kind="quiet" title={p.end.title} onPress={() => setEnding(true)} />
            <Sheet open={ending} onClose={() => setEnding(false)} title={p.end.confirm}><P>{p.end.text}</P><Button kind="danger" title={p.end.button} busy={d.busy} onPress={() => { setEnding(false); void act({ do: 'end' }); }} /></Sheet></> : null}
        </>
      )}</Async>
    </Screen>
  );
}

/** The text, the name, the role and the box. What is missing stands under the button; what was typed stays. */
function SignCard({ heading, t, agree, busy, act }: { heading: string; t: { body: string; sha256: string; why: string }; agree: string; busy: boolean; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { c } = useTheme(); const [name, setName] = useState(''), [title, setTitle] = useState(''), [on, setOn] = useState(false), [missing, setMissing] = useState<string[]>([]);
  const send = async () => {
    const out = [...(name.trim().split(/\s+/).length < 2 ? ['Your full legal name'] : []), ...(title.trim().length < 2 ? ['Your role at the business'] : []), ...(on ? [] : ['Your tick that you agree'])];
    setMissing(out); if (!out.length) await act({ do: 'sign', name, title, agree: on, sha256: t.sha256 });
  };
  return (
    <Section title={heading}>
      <P>{t.why}</P>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 320, borderWidth: 1, borderColor: c.line, borderRadius: 12 }} contentContainerStyle={{ padding: space.m }}><Text selectable style={{ color: c.text, fontSize: type.small + 1, lineHeight: 21 }}>{t.body}</Text></ScrollView>
      <Field label="Full legal name (this is your signature)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
      <Field label="Your role at the business (for example Owner)" value={title} onChangeText={setTitle} maxLength={80} />
      <Check on={on} set={setOn}>{agree}</Check>
      <Button title="Sign the terms" busy={busy} onPress={() => { void send(); }} />
      {missing.length ? <Msg m={{ ok: false, text: `Still needed: ${missing.join(', ')}.` }} /> : null}
    </Section>
  );
}
