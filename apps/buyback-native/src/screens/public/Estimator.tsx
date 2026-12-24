import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { money, type Catalogue } from '../../api';
import { api } from '../../session';
import { Button, Card, Field, Icon, Note, P, Pressy, Row, SearchBox, Sheet, Skeleton, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import { FormBlock } from './FormBlock';
import { dayMonth, QTY } from './pub';
import { leadFormFor } from './leadForms';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

type Cond = Catalogue['conditions'][number] & { checklist?: string[] };
type Q = { ask_us: boolean; quote_id?: string; unit_price_cents?: number; valid_until?: string; model_name?: string };
type SiteInfo = { phone_box_on: boolean; dropoff_enabled: boolean; bulk_threshold: number };

const Chip = ({ on, label, set, disabled }: { on: boolean; label: string; set: () => void; disabled?: boolean }) => {
  const { c } = useTheme();
  return <Pressy role="button" label={label} disabled={disabled} onPress={set}><View accessibilityState={{ selected: on }} style={{ minHeight: HIT, minWidth: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? 'rgba(245,158,11,0.1)' : c.card, opacity: disabled ? 0.5 : 1 }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: on ? '600' : '400' }}>{label}</Text></View></Pressy>;
};
const Label = ({ t }: { t: string }) => { const { c } = useTheme(); return <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{t}</Text>; };

/** The instant estimator, step for step as on the site: type, model, storage, carrier lock, condition, how many; the price from the price table, held for the days shown. */
export function Estimator({ preset, path }: { preset?: string | null; path: string }) {
  const { c, reduce } = useTheme();
  const [cat, setCat] = useState<Catalogue | null>(null); const [site, setSite] = useState<SiteInfo | null>(null); const [loadErr, setLoadErr] = useState<string | null>(null);
  const [typeId, setTypeId] = useState(''); const [model, setModel] = useState(''); const [storage, setStorage] = useState(''); const [locked, setLocked] = useState(''); const [cond, setCond] = useState(''); const [qty, setQty] = useState('1');
  const [picking, setPicking] = useState(false); const [find, setFind] = useState('');
  const [quote, setQuote] = useState<Q | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [claim, setClaim] = useState(false);
  const [email, setEmail] = useState(''); const [kept, setKept] = useState(false); const [phone, setPhone] = useState(''); const [callMsg, setCallMsg] = useState(''); const [callBusy, setCallBusy] = useState(false);
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const load = () => { setLoadErr(null); api.catalogue().then((r) => (r.ok ? setCat(r.data) : setLoadErr(r.error))); api.get<SiteInfo>('public', '/public/site').then((r) => { if (r.ok) setSite(r.data); }); };
  useEffect(load, []);
  useEffect(() => { if (cat && preset && !model) { const t = cat.types.find((x) => x.models.some((m) => m.slug === preset)); if (t) { setTypeId(t.id); setModel(preset); } } }, [cat, preset, model]);
  useEffect(() => { if (quote && !reduce) { pop.setValue(0); Animated.timing(pop, { toValue: 1, duration: 240, useNativeDriver: true }).start(); } }, [quote, reduce, pop]);
  if (loadErr) return <Card><Note kind="bad">{loadErr}</Note><Button kind="quiet" title="Try again" onPress={load} /></Card>;
  if (!cat) return <Card><Skeleton lines={5} /></Card>;
  const models = cat.types.find((t) => t.id === typeId)?.models ?? []; const shown = models.filter((x) => x.name.toLowerCase().includes(find.trim().toLowerCase())); const m = models.find((x) => x.slug === model);
  const bulk = qty === 'bulk'; const ready = !!(typeId && model && (bulk || (cond && locked && (storage || !m?.storages.length))));
  const progress = (typeId ? 1 : 0) + (model ? 1 : 0) + (storage && locked && cond ? 1 : 0);
  const reset = () => { setQuote(null); setClaim(false); setErr(''); };
  const cur = (cat.conditions as Cond[]).find((x) => x.id === cond);
  async function calculate() {
    if (!ready || bulk) return;
    if (!m?.storages.length) { setQuote({ ask_us: true, model_name: m?.name }); return; }
    setBusy(true); setErr('');
    const r = await api.quote({ model, storage, condition: cond, carrier_locked: locked === 'locked', quantity: QTY.find(([l]) => l === qty)?.[1] ?? 1 });
    setBusy(false);
    if (r.ok) setQuote(r.data as unknown as Q); else setErr(r.error);
  }
  const price = quote?.unit_price_cents ? money(quote.unit_price_cents).replace(/\.00$/, '') : '';
  const carry = quote && !quote.ask_us && quote.quote_id ? { quote_id: quote.quote_id, model_name: quote.model_name ?? '', storage, condition_label: cur?.label ?? '' } : null;
  const call = async (now: boolean) => { setCallBusy(true); const r = await api.post<{ reply_time?: string }>('public', '/phone-box', { phone, quote_id: quote?.quote_id, now, path }); setCallBusy(false); setCallMsg(r.ok ? (now ? 'Thanks. Keep your phone near you: a person calls you in the next few minutes, from a Canadian number.' : `Thanks. A person calls you ${r.data.reply_time ?? 'soon'}, from a Canadian number.`) : r.error); };
  return (
    <Card>
      <View accessibilityElementsHidden style={{ flexDirection: 'row', gap: space.s }}>{[1, 2, 3].map((s) => <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: s <= progress ? c.accent : c.line }} />)}</View>
      <Label t="Device type" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{cat.types.map((t) => <View key={t.id} style={{ flexBasis: '45%', flexGrow: 1 }}><Chip on={t.id === typeId} label={t.name} set={() => { setTypeId(t.id); setModel(''); setStorage(''); reset(); setFind(''); setPicking(true); }} /></View>)}</View>
      {typeId ? <><Label t="Model" /><Pressy label={m ? `Model: ${m.name}. Change it` : 'Choose the model'} onPress={() => { setFind(''); setPicking(true); }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: HIT, paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: m ? c.accent : c.line, backgroundColor: m ? 'rgba(245,158,11,0.1)' : c.card }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: m ? '600' : '400' }}>{m?.name ?? 'Choose the model'}</Text><Icon name="down" size={18} color={c.text2} /></View></Pressy>
        <Sheet open={picking} onClose={() => setPicking(false)} title="Choose the model">{models.length > 8 ? <SearchBox label="Search models" value={find} onChange={setFind} /> : null}
          <View>{shown.map((x, k) => <Row key={x.slug} title={x.name} trailing={x.slug === model ? 'Chosen' : undefined} last={k === shown.length - 1} onPress={() => { setModel(x.slug); setStorage(''); reset(); setPicking(false); }} />)}</View>{shown.length ? null : <P quiet>No model matches. Try fewer letters, or ask us from the Contact page.</P>}</Sheet></> : null}
      {m ? <><Label t="Storage" />{m.storages.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{m.storages.map((x) => <Chip key={x} on={x === storage} label={x} set={() => { setStorage(x); reset(); }} />)}</View> : <P quiet>Ask us for this model</P>}</> : null}
      {m ? <><Label t="Carrier locked?" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Chip on={locked === 'unlocked'} label="Unlocked" set={() => { setLocked('unlocked'); reset(); }} /><Chip on={locked === 'locked'} label="Carrier locked" set={() => { setLocked('locked'); reset(); }} /></View></> : null}
      {m ? <><Label t="Condition" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{(cat.conditions as Cond[]).map((x) => <Chip key={x.id} on={x.id === cond} label={x.label} set={() => { setCond(x.id); reset(); }} />)}</View></> : null}
      {cur ? <View style={{ backgroundColor: c.surface, borderRadius: radius.inner, padding: space.m, gap: 2 }}><Text style={{ color: c.text, fontWeight: '600' }}>{cur.label}: {cur.summary}</Text>{(cur.checklist ?? []).map((x) => <Text key={x} style={{ color: c.text2, fontSize: type.small }}>{`• ${x}`}</Text>)}</View> : null}
      <Label t="How many devices?" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{QTY.map(([l]) => <Chip key={l} on={qty === l} label={l} set={() => { setQty(l); reset(); }} />)}<Chip on={bulk} label={`${cat.bulk_threshold} or more (bulk)`} set={() => { setQty('bulk'); reset(); }} /></View>
      {bulk ? <P>Selling {cat.bulk_threshold} or more? Use the business form on this page or the business pages for one bulk quote.</P>
        : <><Button title={busy ? 'Working it out' : 'Get my price'} busy={busy} disabled={!ready} onPress={calculate} />{!ready ? <P quiet>Choose the device type, model, storage, carrier lock and condition to see your quote.</P> : null}</>}
      {err ? <Note kind="bad">{err}</Note> : null}
      {quote && !quote.ask_us ? (
        <Animated.View accessibilityLiveRegion="polite" style={{ backgroundColor: '#0F1B2D', borderRadius: radius.outer, padding: space.xl, gap: space.s, alignItems: 'center', opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: type.small, textTransform: 'uppercase' }}>Your quote</Text>
          <Text style={{ color: '#F59E0B', fontSize: type.display, fontWeight: '700' }}>{price}{qty !== '1' ? <Text style={{ fontSize: type.body, color: 'rgba(255,255,255,0.7)' }}> each</Text> : null}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center' }}>Held until {quote.valid_until ? dayMonth(quote.valid_until) : ''}. We confirm the final offer when we inspect the device.</Text>
          {!claim ? <Button kind="accent" title="Claim this offer" onPress={() => setClaim(true)} /> : null}
        </Animated.View>) : null}
      {quote && !quote.ask_us ? <View style={{ gap: space.m }}>
          {!claim && !kept ? <View style={{ alignSelf: 'stretch', gap: space.s }}><><Field label="Email me this quote" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />{isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}</>
            <Button kind="quiet" title="Email it to me" disabled={!email.trim()} onPress={async () => { const r = await api.post('public', '/quote/keep', { quote_id: quote.quote_id, email }); if (r.ok) setKept(true); else setErr(r.error); }} /></View> : null}
          {kept ? <Note kind="ok">Saved. We will email you the quote.</Note> : null}
          {!claim && site?.phone_box_on ? (callMsg ? <P>{callMsg}</P> : <View style={{ alignSelf: 'stretch', gap: space.s }}>
            <Field label="Prefer a call? Your mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
            <Button title="Call me now" busy={callBusy} disabled={!phone.trim()} onPress={() => call(true)} /><Button kind="quiet" title="Call me back later" busy={callBusy} disabled={!phone.trim()} onPress={() => call(false)} /></View>) : null}
        </View> : null}
      {quote?.ask_us ? <View accessibilityLiveRegion="polite" style={{ borderRadius: radius.outer, borderWidth: 1, borderColor: c.accent, padding: space.l, gap: space.s }}>
        <Text style={{ color: c.text, fontWeight: '600' }}>Ask us for this one</Text><P quiet>We do not have a current price online for this device. Send it to us and a person replies with an offer.</P>
        <FormBlock form={leadFormFor('ask_us', site?.dropoff_enabled)} path={path} extra={{}} initial={{ model_name: [m?.name, storage].filter(Boolean).join(', ') }} /></View> : null}
      {claim && carry ? <FormBlock form={leadFormFor('sell', site?.dropoff_enabled)} path={path} extra={carry} omit={['model_name']} intro={`${price} for your ${carry.model_name}, ${storage}, ${carry.condition_label}. This quote is carried into your request.`} /> : null}
    </Card>
  );
}
