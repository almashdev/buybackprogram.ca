import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Disclosure, Field, H2, Note, P, Photo, Reveal, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { useNav } from '../../nav';
import { Check, Pick, Section, useFileUrl } from './kit';
import { Qr } from './Draw';
import type { ResultSet, SaleVM, TestVM } from './types';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

export type ActFn = (body: Record<string, unknown>) => Promise<unknown>;
const PROVINCES = ['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE', 'NT', 'YT', 'NU'].map((p) => ({ value: p, label: p }));

export function Steps({ steps }: { steps: NonNullable<SaleVM['steps']> }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel="Progress" style={{ flexDirection: 'row', gap: 4 }}>
      {steps.map((s) => (
        <View key={s.label} accessibilityState={{ selected: s.now }} style={{ flex: 1, borderTopWidth: 4, borderColor: s.on ? c.accent : c.line, paddingTop: 6 }}>
          <Text style={{ fontSize: 11, textAlign: 'center', color: s.on ? c.text : c.text2, fontWeight: s.on ? '700' : '400' }}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Accept and sign, on one screen, listing what is missing beside the button (the site's AcceptForm). */
export function AcceptCard({ a, act, busy, sellerEmail }: { a: NonNullable<SaleVM['accept']>; act: ActFn; busy: boolean; sellerEmail: string | null }) {
  const { c } = useTheme();
  const [name, setName] = useState(''); const [title, setTitle] = useState(''); const [email, setEmail] = useState('');
  const [line1, setLine1] = useState(''); const [city, setCity] = useState(''); const [prov, setProv] = useState('ON'); const [postal, setPostal] = useState('');
  const [way, setWay] = useState(a.route === 'dropoff' && a.dropoff ? 'dropoff' : 'mail');
  const [method, setMethod] = useState(a.methods[0]?.id ?? ''); const [detail, setDetail] = useState(a.methods[0]?.id === 'etransfer' ? sellerEmail ?? '' : '');
  const [d, setD] = useState([false, false, false, false]);
  const [missing, setMissing] = useState<string[]>([]); const [why, setWhy] = useState(''); const [declining, setDeclining] = useState(false);
  const m = a.methods.find((x) => x.id === method);
  const send = async () => {
    const out: string[] = [];
    if (name.trim().split(/\s+/).length < 2) out.push('Your full legal name');
    if (a.bulk && title.trim().length < 2) out.push('Your role at the company');
    if (!line1.trim()) out.push('Street address');
    if (!city.trim()) out.push('City');
    if (!/^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/.test(postal.trim())) out.push('Postal code');
    if (!a.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) out.push('Email address');
    if (m?.detail_label && !detail.trim()) out.push(m.detail_label);
    if (d.some((x) => !x)) out.push('Each of the four declarations');
    setMissing(out);
    if (out.length) return;
    await act({ action: 'accept', name, signer_title: title, email: a.email ? undefined : email, route: a.bulk ? '' : a.dropoff ? way : 'mail', payout_method: method, payout_detail: detail,
      address: { line1, city, province: prov, postal }, declares: { owner: d[0], not_stolen: d[1], signed_out: d[2], truthful: d[3] } });
  };
  return (
    <Reveal i={1}>
      <Card>
        <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>Our offer</Text>
        <Text style={{ color: c.text, fontSize: 34, fontWeight: '700' }}>{a.amount}</Text>
        <P quiet>{a.detail}</P>
        <P quiet>{a.note}</P>
        <H2>{a.heading}</H2>
        <Field label="Full legal name (this is your signature)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
        {a.bulk ? <Field label={`Your role at ${a.company ?? 'the company'} (for example Office manager or IT lead)`} value={title} onChangeText={setTitle} maxLength={80} /> : null}
        {!a.email ? <><Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />{isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}</> : null}
        <Field label={a.bulk ? 'Company street address' : 'Street address'} value={line1} onChangeText={setLine1} autoComplete="street-address" maxLength={120} />
        <Field label="City" value={city} onChangeText={setCity} maxLength={80} />
        <Pick label="Province" value={prov} options={PROVINCES} onChange={setProv} />
        <Field label="Postal code" value={postal} onChangeText={setPostal} autoCapitalize="characters" autoComplete="postal-code" maxLength={7} />
        {!a.bulk && a.dropoff ? <Pick label="How you will get it to us" value={way} onChange={setWay} options={[{ value: 'mail', label: 'Mail it in with our prepaid label' }, { value: 'dropoff', label: 'Drop it off' }]} /> : null}
        <Pick label="How you want to be paid" value={method} options={a.methods.map((x) => ({ value: x.id, label: x.label }))} onChange={(v) => { setMethod(v); setDetail(v === 'etransfer' ? sellerEmail ?? '' : ''); }} />
        {m?.detail_label ? <Field label={m.detail_label} value={detail} onChangeText={setDetail} autoCapitalize="none" maxLength={160} /> : null}
        <Disclosure title={a.bill_title}><Text style={{ color: c.text2, fontSize: type.small, lineHeight: 19 }}>{a.bill_text}</Text></Disclosure>
        <Text style={{ color: c.text, fontWeight: '600' }}>I declare that</Text>
        {a.declares.map((t, i) => <Check key={i} on={d[i]!} set={(v) => setD(d.map((x, j) => (j === i ? v : x)))}>{t}</Check>)}
        <Button title={a.button} busy={busy} onPress={send} />
        {missing.length ? <View accessibilityLiveRegion="polite">{missing.map((x) => <Note key={x} kind="bad">{`${x} is missing.`}</Note>)}</View> : null}
        {a.can_decline ? (declining ? (
          <View style={{ gap: space.s }}>
            <Field label="Tell us why (optional)" value={why} onChangeText={setWhy} maxLength={300} />
            <Button kind="quiet" title="Decline the offer" busy={busy} onPress={async () => { await act({ action: 'decline', reason: why }); }} />
          </View>
        ) : <Button kind="quiet" title="This offer is not for me" onPress={() => setDeclining(true)} />) : null}
      </Card>
    </Reveal>
  );
}

/** The final offer after inspection: what was found, what you sign, sign or decline (the site's final offer card). */
export function FinalCard({ f, act, busy, token }: { f: NonNullable<SaleVM['final']>; act: ActFn; busy: boolean; token: string }) {
  const { c } = useTheme(); const url = useFileUrl(token); const [name, setName] = useState(''); const [seen, setSeen] = useState(false); const [ask, setAsk] = useState(false); return (
    <Reveal i={1}>
      <Card>
        <H2>{f.heading}</H2>
        <P quiet>{f.intro}</P>
        <P>{f.found}</P>
        {f.lines.map((l) => <Text key={l} style={{ color: c.text2, fontSize: type.small }}>{`• ${l}`}</Text>)}
        {f.inspection_photos.map((id, i) => <View key={id} style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small }}>{`Inspection photo ${i + 1}`}</Text><Photo uri={url(id)} alt={`Inspection photo ${i + 1}`} /></View>)}
        {f.tests_note ? <P>{f.tests_note}</P> : null}
        {f.can_act ? (
          <View style={{ gap: space.m }}>
            {f.price_change_text ? <Disclosure title={f.price_change_title}><Text style={{ color: c.text2, fontSize: type.small, lineHeight: 19 }}>{f.price_change_text}</Text></Disclosure> : null}
            <Field label="Full legal name (this is your signature)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
            <Check on={seen} set={setSeen}>{f.declare}</Check>
            <Button title={f.sign_button} busy={busy} disabled={!name.trim() || !seen} onPress={async () => { await act({ action: 'final_accept', name, declares: { seen } }); }} />
            {ask ? <View style={{ gap: space.s }}><Note kind="warn">Decline the final offer? We send your device back at no cost.</Note><Button kind="quiet" title="Decline and send it back to me" busy={busy} onPress={async () => { await act({ action: 'final_decline' }); setAsk(false); }} /><Button kind="quiet" title="Keep the offer" onPress={() => setAsk(false)} /></View>
              : <Button kind="quiet" title="Decline and send it back to me" onPress={() => setAsk(true)} />}
          </View>
        ) : null}
        <P quiet>{f.return_note}</P>
      </Card>
    </Reveal>
  );
}

/** What happens next, and the tip card while the payout is being prepared. */
export function NextCard({ n, act, busy }: { n: NonNullable<SaleVM['next']>; act: ActFn; busy: boolean }) {
  const { open } = useNav();
  const [tipping, setTipping] = useState(false); const [pick, setPick] = useState<number | null>(null); const [own, setOwn] = useState('');
  const tip = n.tip;
  return (
    <Reveal i={2}>
      <Card>
        <H2>{n.heading}</H2>
        {n.lines.map((l, i) => (
          <View key={i} style={{ gap: space.xs }}>
            {l.bad ? <Note kind="bad">{l.text}</Note> : <P>{l.text}</P>}
            {l.link ? <Button kind="quiet" title={l.link.label} onPress={() => open(l.link!.to)} /> : null}
          </View>
        ))}
        {tip && 'thanks' in tip ? <P quiet>{tip.thanks}</P> : null}
        {tip && 'options' in tip ? (tipping ? (
          <View style={{ gap: space.s }}>
            <P quiet>{tip.intro}</P>
            {tip.options.map((o) => <Check key={o.cents} on={pick === o.cents} set={() => { setPick(o.cents); setOwn(''); }}>{o.label}</Check>)}
            <Field label={tip.max} value={own} onChangeText={(v) => { setOwn(v); setPick(null); }} keyboardType="decimal-pad" />
            <Button title="Leave the tip" busy={busy} disabled={pick === null && !own.trim()} onPress={async () => { await act(pick !== null ? { action: 'tip', cents: pick } : { action: 'tip', dollars: own }); setTipping(false); }} />
          </View>
        ) : <Button kind="quiet" title="Leave a tip for the team (optional)" onPress={() => setTipping(true)} />) : null}
      </Card>
    </Reveal>
  );
}

function Results({ r, token }: { r: ResultSet; token: string }) {
  const { c } = useTheme(); const url = useFileUrl(token);
  const tone = (t: string) => (t === 'ok' ? c.ok : t === 'bad' ? c.bad : t === 'quiet' ? c.text2 : c.text);
  const line = (x: ResultSet['loud'][number]) => (
    <View key={x.label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}>
      <Text style={{ flex: 1, color: c.text, fontSize: type.small + 1 }}>{x.label}</Text>
      <Text style={{ color: tone(x.tone), fontWeight: '600', fontSize: type.small + 1, textAlign: 'right', flexShrink: 1 }}>{x.word}{x.reason ? ` (${x.reason})` : ''}</Text>
      {x.photos.map((id, i) => <View key={id} style={{ width: '100%', gap: 2 }}><Text style={{ color: c.text2, fontSize: 12 }}>{`Photo ${i + 1}`}</Text><Photo uri={url(id)} alt={`${x.label}, photo ${i + 1}`} ratio={16 / 9} /></View>)}
    </View>
  );
  return (
    <View style={{ gap: space.s }}>
      {r.loud.length ? <View style={{ borderWidth: 1, borderColor: c.bad, borderRadius: 10, padding: space.m }}><Text style={{ color: c.text, fontWeight: '600' }}>Failed or skipped</Text>{r.loud.map(line)}</View> : null}
      <Disclosure title={`Every result (${r.count})`}>{r.sections.map((s) => <View key={s.section}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{s.section}</Text>{s.rows.map(line)}</View>)}</Disclosure>
    </View>
  );
}

/** The device tests on the sale page: start a self-test, the QR code, your own results and ours. */
export function TestCards({ tests, act, busy, token }: { tests: TestVM[]; act: ActFn; busy: boolean; token: string }) {
  const { open } = useNav();
  return (
    <>
      {tests.map((t, i) => (
        <Section key={t.n} i={3 + i} title={t.heading}>
          {t.intro ? <P quiet>{t.intro}</P> : null}
          {t.differs ? <P>{t.differs}</P> : null}
          {t.accessory ? <P>{t.accessory}</P> : null}
          {t.results ? <Results r={t.results} token={token} /> : null}
          {t.open ? <View style={{ gap: space.m, alignItems: 'flex-start' }}>
            <Qr rows={t.open.qr} /><P>{t.open.text}</P>
            <Button title="Open the test on this phone" onPress={() => open(t.open!.to)} />
            {t.open.progress ? <P quiet>{t.open.progress}</P> : null}</View> : null}
          {t.start ? <View style={{ gap: space.s }}>{t.start.text ? <P quiet>{t.start.text}</P> : null}
            <Button kind={t.start.quiet ? 'quiet' : 'primary'} title={t.start.label} busy={busy} onPress={async () => { await act({ action: 'test_start', n: t.start!.n }); }} /></View> : null}
        </Section>
      ))}
    </>
  );
}

export function Messages({ m, act, busy }: { m: NonNullable<SaleVM['messages']>; act: ActFn; busy: boolean }) {
  const { c } = useTheme(); const [body, setBody] = useState('');
  return (
    <Section title="Messages" i={6}>
      {m.empty ? <P quiet>{m.empty}</P> : null}
      {m.list.map((x) => (
        <View key={x.id} style={{ backgroundColor: x.mine ? 'rgba(245,158,11,0.12)' : c.surface, borderRadius: 10, padding: space.m, marginLeft: x.mine ? space.xl : 0, marginRight: x.mine ? 0 : space.xl, gap: 2 }}>
          <Text style={{ color: c.text2, fontSize: 12 }}>{x.who}</Text><Text style={{ color: c.text }}>{x.body}</Text>
        </View>
      ))}
      {m.can_send ? <><Field label="Your message" value={body} onChangeText={setBody} multiline maxLength={4000} style={{ minHeight: 88, textAlignVertical: 'top' }} />
        <Button kind="quiet" title="Send message" busy={busy} disabled={!body.trim()} onPress={async () => { const r = await act({ action: 'message', body }); if (r) setBody(''); }} /></> : null}
    </Section>
  );
}

