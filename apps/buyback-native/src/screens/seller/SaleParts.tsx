import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Button, Card, Disclosure, Field, H2, Note, P, Photo, Pressy, Reveal, Sheet, useTheme } from '../../ui';
import { space, TINT, type } from '../../theme';
import { useNav } from '../../nav';
import { Check, Pick, Section, useFileUrl, PriceLines } from './kit';
import { Qr } from './Draw';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import type { sellerPhotos } from '../../uploads';
import type { GoVM, NowVM, ResultSet, Saved, SaleVM, TestVM } from './types';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

export type ActFn = (body: Record<string, unknown>) => Promise<unknown>;
const PROVINCES = ['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE', 'NT', 'YT', 'NU'].map((p) => ({ value: p, label: p }));

export function Steps({ steps }: { steps: NonNullable<SaleVM['steps']> }) {
  const { c } = useTheme(); const at = Math.max(steps.findIndex((s) => s.now), 0);
  return (
    <View accessible accessibilityLabel={`Progress: step ${at + 1} of ${steps.length}, ${steps[at]!.label}`} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>{steps.map((s) => <View key={s.label} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: s.on ? c.accent : c.line }} />)}</View>
      <Text style={{ color: c.text, fontWeight: '600', fontSize: type.small + 1 }}>{`Step ${at + 1} of ${steps.length}: ${steps[at]!.label}`}</Text>
    </View>
  );
}

/** A link from the sale: a screen, a PDF in the app's viewer, or the carrier's page in the phone's browser. */
export function Go({ l }: { l: GoVM }) {
  const { open, openPdf } = useNav(); const { c } = useTheme();
  return <Pressy role="link" label={l.label} onPress={() => { if (l.kind === 'page') open(l.to); else if (l.kind === 'pdf') openPdf(l.to, l.label); else Linking.openURL(l.to).catch(() => {}); }}><Text style={{ color: c.text, textDecorationLine: 'underline', fontWeight: '600', paddingVertical: space.xs }}>{l.label}</Text></Pressy>;
}

/** "What happens now", first on a sale and on a request (the site's NextCard). */
export function NowCard({ n }: { n: NowVM }) {
  const { open } = useNav(); const { c } = useTheme();
  const eye = (t: string) => <Text accessibilityRole="header" style={{ color: c.text2, fontSize: type.small, letterSpacing: 1 }}>{t.toUpperCase()}</Text>;
  return (
    <Reveal i={1}>
      <Card>
        {eye('What happens now')}
        <H2>{n.title}</H2>
        {eye('You')}
        {n.you.map((t) => <View key={t.text} style={{ gap: space.xs }}>{n.bad ? <Note kind="bad">{t.text}</Note> : <P>{t.text}</P>}{t.link ? <Go l={t.link} /> : null}</View>)}
        {n.we ? <>{eye('Us')}<P>{n.we}</P></> : null}
        {n.by ? <>{eye('By when')}<Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{n.by}</Text></> : null}
        {n.track ? <View style={{ gap: space.xs }}><P>{n.track.text}</P>{n.track.link ? <Go l={n.track.link} /> : null}</View> : null}
        {n.cta ? <Button title={n.cta.label} onPress={() => open(n.cta!.to)} /> : null}
      </Card>
    </Reveal>
  );
}

/** The get-ready steps. A tick shows at once and is saved with the sale; a refused tick goes back. */
export function ReadyCard({ r, act, photos, token, canUpload }: { r: NonNullable<SaleVM['ready']>; act: ActFn; photos: ReturnType<typeof sellerPhotos>; token: string; canUpload: boolean }) {
  const [now, setNow] = useState<Record<string, boolean>>({});
  const tick = async (key: string, on: boolean) => { setNow((p) => ({ ...p, [key]: on })); await act({ action: 'ready', key, on }); setNow((p) => { const q = { ...p }; delete q[key]; return q; }); };
  const steps = r.steps.map((s) => ({ ...s, done: now[s.key] ?? s.done })), done = steps.filter((s) => s.done).length;
  return (
    <Section title="Get it ready to send" i={2}>
      <P quiet>{done === steps.length ? 'All done. Thank you.' : `${done} of ${steps.length} done. ${r.intro}`}</P>
      {steps.map((s) => <View key={s.key} style={{ gap: space.xs }}><Check on={s.done} set={(v) => { if (canUpload) tick(s.key, v); }}>{s.title}</Check>
        <View style={{ paddingLeft: 24 + space.m, gap: space.xs }}>{s.lines.map((l) => <View key={l.text}><P quiet>{l.text}</P>{l.link ? <Go l={l.link} /> : null}</View>)}</View></View>)}
      <P quiet>{r.note}</P>
      {canUpload ? <View style={{ gap: space.s }}><P quiet>{r.photo_text}</P><Thumbs ids={r.photos} token={token} name="Your photo" /><MultiPhoto {...photos} already={r.photos.length} label="Photos of the device" hint="Pick as many as you like. They send while you carry on." /></View> : null}
    </Section>
  );
}

/** Photos of the sale as small pictures; a tap opens one full size. */
export function Thumbs({ ids, token, name }: { ids: string[]; token: string; name: string }) {
  const url = useFileUrl(token); const [at, setAt] = useState<number | null>(null); const [bad, setBad] = useState<string[]>([]);
  if (!ids.length) return null;
  const words = (i: number) => `${name} ${i + 1} of ${ids.length}`;
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {ids.map((id, i) => bad.includes(id) ? null : <View key={id} style={{ width: 88 }}><Pressy role="button" label={`${words(i)}, open full size`} onPress={() => setAt(i)}><Photo uri={url(id)} alt={words(i)} ratio={1} onFail={() => setBad((b) => [...b, id])} /></Pressy></View>)}
      </View>
      {bad.length ? <><P quiet>{ids.length === 1 ? 'The photo did not load.' : bad.length === ids.length ? 'The photos did not load.' : `${bad.length} of ${ids.length} photos did not load.`}</P><Button kind="quiet" title="Try again" onPress={() => setBad([])} /></> : null}
      <Sheet open={at !== null} onClose={() => setAt(null)} title={at === null ? name : words(at)}>{at === null ? null : <Photo whole uri={url(ids[at]!)} alt={words(at)} ratio={3 / 4} />}</Sheet>
    </View>
  );
}

/** The address on a bill of sale: its fields, what is missing, and the value to send. */
function useAddress(home: Saved['address'] | undefined, label: string) {
  const [line1, setLine1] = useState(home?.line1 ?? ''); const [city, setCity] = useState(home?.city ?? ''); const [prov, setProv] = useState(PROVINCES.some((p) => p.value === home?.province) ? home!.province! : 'ON'); const [postal, setPostal] = useState(home?.postal ?? '');
  const missing = [...(line1.trim() ? [] : ['Street address']), ...(city.trim() ? [] : ['City']), ...(/^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/.test(postal.trim()) ? [] : ['Postal code'])];
  return { missing, value: { line1, city, province: prov, postal }, fields: <>
    <Field label={label} value={line1} onChangeText={setLine1} autoComplete="street-address" maxLength={120} />
    <Field label="City" value={city} onChangeText={setCity} maxLength={80} />
    <Pick label="Province" value={prov} options={PROVINCES} onChange={setProv} />
    <Field label="Postal code" value={postal} onChangeText={setPostal} autoCapitalize="characters" autoComplete="postal-code" maxLength={7} /></> };
}

/** The bill of sale signed once more: the name on the account, the address and the four declarations (the site's form with "again"). */
export function AgainCard({ a, act, busy }: { a: NonNullable<SaleVM['again']>; act: ActFn; busy: boolean }) {
  const { c } = useTheme(); const { open } = useNav(); const at = useAddress(a.saved?.address, a.bulk ? 'Company street address' : 'Street address');
  const [name, setName] = useState(a.saved?.name ?? ''); const [title, setTitle] = useState(''); const [d, setD] = useState([false, false, false, false]); const [missing, setMissing] = useState<string[]>([]);
  const send = async () => {
    const out = [...(name.trim().split(/\s+/).length < 2 ? ['Your full legal name'] : []), ...(a.bulk && title.trim().length < 2 ? ['Your role at the company'] : []), ...at.missing, ...(d.some((x) => !x) ? ['Each of the four declarations'] : [])];
    setMissing(out);
    if (!out.length) await act({ action: 'sign_again', name, signer_title: title, address: at.value, declares: { owner: d[0], not_stolen: d[1], signed_out: d[2], truthful: d[3] } });
  };
  return (
    <Reveal i={1}>
      <Card>
        <H2>{a.heading}</H2>
        <P>{a.why}</P>
        <P quiet>{a.note}</P>
        <Button kind="quiet" title="Correct my name" onPress={() => open('/account/profile')} />
        <Field label="Your name as on your account (this is your signature)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
        {a.bulk ? <Field label={`Your role at ${a.company ?? 'the company'} (for example Office manager or IT lead)`} value={title} onChangeText={setTitle} maxLength={80} /> : null}
        {at.fields}
        <Disclosure title={a.bill_title}><Text style={{ color: c.text2, fontSize: type.small, lineHeight: 19 }}>{a.bill_text}</Text></Disclosure>
        <Text style={{ color: c.text, fontWeight: '600' }}>I declare that</Text>
        {a.declares.map((t, i) => <Check key={i} on={d[i]!} set={(v) => setD(d.map((x, j) => (j === i ? v : x)))}>{t}</Check>)}
        <Button title={a.button} busy={busy} onPress={send} />
        {missing.length ? <View accessibilityLiveRegion="polite">{missing.map((x) => <Note key={x} kind="bad">{`${x} is missing.`}</Note>)}</View> : null}
      </Card>
    </Reveal>
  );
}

/** Accept and sign, on one screen, listing what is missing beside the button (the site's AcceptForm). */
export function AcceptCard({ a, act, busy, sellerEmail }: { a: NonNullable<SaleVM['accept']>; act: ActFn; busy: boolean; sellerEmail: string | null }) {
  const { c } = useTheme();
  // what the signed-in seller saved with an earlier sale; an older site sends nothing
  const kept = a.saved, at = useAddress(kept?.address, a.bulk ? 'Company street address' : 'Street address'), first = a.methods.find((x) => x.id === kept?.payout_method) ?? a.methods[0];
  const payTo = (id: string | undefined) => (id && id === kept?.payout_method && kept.payout_detail ? kept.payout_detail : id === 'etransfer' ? sellerEmail ?? '' : '');
  const [name, setName] = useState(kept?.name ?? ''); const [title, setTitle] = useState(''); const [email, setEmail] = useState('');
  const [way, setWay] = useState(a.route === 'dropoff' && a.dropoff ? 'dropoff' : 'mail');
  const [method, setMethod] = useState(first?.id ?? ''); const [detail, setDetail] = useState(payTo(first?.id));
  const [d, setD] = useState([false, false, false, false]);
  const [missing, setMissing] = useState<string[]>([]); const [why, setWhy] = useState(''); const [declining, setDeclining] = useState(false);
  const m = a.methods.find((x) => x.id === method);
  const send = async () => {
    const out: string[] = [];
    if (name.trim().split(/\s+/).length < 2) out.push('Your full legal name');
    if (a.bulk && title.trim().length < 2) out.push('Your role at the company');
    out.push(...at.missing);
    if (!a.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) out.push('Email address');
    if (m?.detail_label && !detail.trim()) out.push(m.detail_label);
    if (method === 'cash' && !a.bulk && !(a.dropoff && way === 'dropoff')) out.push('Drop-off (cash is paid at drop-off only)');
    if (d.some((x) => !x)) out.push('Each of the four declarations');
    setMissing(out);
    if (out.length) return;
    await act({ action: 'accept', name, signer_title: title, email: a.email ? undefined : email, route: a.bulk ? '' : a.dropoff ? way : 'mail', payout_method: method, payout_detail: detail,
      address: at.value, declares: { owner: d[0], not_stolen: d[1], signed_out: d[2], truthful: d[3] } });
  };
  return (
    <Reveal i={1}>
      <Card>
        <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>Our offer</Text>
        <Text style={{ color: c.text, fontSize: 34, fontWeight: '700' }}>{a.amount}</Text>
        <P quiet>{a.detail}</P>
        {a.rows.length ? <PriceLines rows={a.rows} /> : null}
        <P quiet>{a.note}</P>
        <H2>{a.heading}</H2>
        <Field label="Full legal name (this is your signature)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
        {a.bulk ? <Field label={`Your role at ${a.company ?? 'the company'} (for example Office manager or IT lead)`} value={title} onChangeText={setTitle} maxLength={80} /> : null}
        {!a.email ? <><Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />{isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}</> : null}
        {at.fields}
        {!a.bulk && a.dropoff ? <Pick label="How you will get it to us" value={way} onChange={setWay} options={[{ value: 'mail', label: 'Mail it in with our prepaid label' }, { value: 'dropoff', label: 'Drop it off' }]} /> : null}
        <Pick label="How you want to be paid" value={method} options={a.methods.map((x) => ({ value: x.id, label: x.label }))} onChange={(v) => { setMethod(v); setDetail(payTo(v)); }} />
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
  const { c } = useTheme(); const [name, setName] = useState(''); const [seen, setSeen] = useState(false); const [ask, setAsk] = useState(false); return (
    <Reveal i={1}>
      <Card>
        <H2>{f.heading}</H2>
        <P quiet>{f.intro}</P>
        <P>{f.found}</P>
        {f.rows.length ? <PriceLines rows={f.rows} /> : null}
        {f.lines.map((l) => <Text key={l} style={{ color: c.text2, fontSize: type.small }}>{`• ${l}`}</Text>)}
        <Thumbs ids={f.inspection_photos} token={token} name="Inspection photo" />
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

/** The tip, while the payout is being prepared. */
export function TipCard({ tip, act, busy }: { tip: NonNullable<SaleVM['tip']>; act: ActFn; busy: boolean }) {
  const [tipping, setTipping] = useState(false); const [pick, setPick] = useState<number | null>(null); const [own, setOwn] = useState('');
  if ('thanks' in tip) return <P quiet>{tip.thanks}</P>;
  if (!tipping) return <Button kind="quiet" title="Leave a tip for the team (optional)" onPress={() => setTipping(true)} />;
  return (
    <Card>
      <P quiet>{tip.intro}</P>
      {tip.options.map((o) => <Check key={o.cents} on={pick === o.cents} set={() => { setPick(o.cents); setOwn(''); }}>{o.label}</Check>)}
      <Field label={tip.max} value={own} onChangeText={(v) => { setOwn(v); setPick(null); }} keyboardType="decimal-pad" />
      <Button title="Leave the tip" busy={busy} disabled={pick === null && !own.trim()} onPress={async () => { if (await act(pick !== null ? { action: 'tip', cents: pick } : { action: 'tip', dollars: own })) setTipping(false); }} />
    </Card>
  );
}

function Results({ r, token }: { r: ResultSet; token: string }) {
  const { c } = useTheme();
  const tone = (t: string) => (t === 'ok' ? c.ok : t === 'bad' ? c.bad : t === 'quiet' ? c.text2 : c.text);
  const line = (x: ResultSet['loud'][number]) => (
    <View key={x.label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}>
      <Text style={{ flex: 1, color: c.text, fontSize: type.small + 1 }}>{x.label}</Text>
      <Text style={{ color: tone(x.tone), fontWeight: '600', fontSize: type.small + 1, textAlign: 'right', flexShrink: 1 }}>{x.word}{x.reason ? ` (${x.reason})` : ''}</Text>
      <Thumbs ids={x.photos} token={token} name={`${x.label}, photo`} />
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
        <View key={x.id} style={{ backgroundColor: x.mine ? TINT : c.surface, borderRadius: 10, padding: space.m, marginLeft: x.mine ? space.xl : 0, marginRight: x.mine ? 0 : space.xl, gap: 2 }}>
          <Text style={{ color: c.text2, fontSize: type.small }}>{x.who}</Text><Text style={{ color: c.text }}>{x.body}</Text>
        </View>
      ))}
      {m.can_send ? <><Field label="Your message" value={body} onChangeText={setBody} multiline maxLength={4000} style={{ minHeight: 88, textAlignVertical: 'top' }} />
        <Button kind="quiet" title="Send message" busy={busy} disabled={!body.trim()} onPress={async () => { const r = await act({ action: 'message', body }); if (r) setBody(''); }} /></> : null}
    </Section>
  );
}


/** The seller changed their mind while the device is still with them. */
export function CancelCard({ act, busy }: { act: ActFn; busy: boolean }) {
  const [have, setHave] = useState(false); const [reason, setReason] = useState('');
  return (
    <Disclosure title="I changed my mind">
      <P quiet>You can cancel while the device is still with you. It costs nothing.</P>
      <Check on={have} set={setHave}>I still have the device.</Check>
      <Field label="Tell us why (optional)" value={reason} onChangeText={setReason} maxLength={300} />
      <Button kind="quiet" title="Cancel the sale" busy={busy} disabled={!have} onPress={() => act({ action: 'cancel', have_it: have, reason })} />
    </Disclosure>
  );
}
