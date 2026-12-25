import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import type { Catalogue } from '../../api';
import { api } from '../../session';
import { Button, Card, Field, Icon, Note, P, Pressy, Row, SearchBox, Sheet, Skeleton, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import { FormBlock } from './FormBlock';
import { pageRef } from './pageRef';
import { PriceWatch } from './PriceWatch';
import { dayMonth } from './pub';
import { leadFormFor } from './leadForms';
import { loadList, saveList } from './listStore';
import { askNote, cash, kindOf, lineDetail, refOf, summaryOf, type QuoteList, type QuoteRef } from './quoteList';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

type Cond = Catalogue['conditions'][number] & { checklist?: string[] };
type SiteInfo = { phone_box_on: boolean; dropoff_enabled: boolean; bulk_threshold: number; watch_consent: string };
const MAX = 2000;

const Chip = ({ on, label, sub, set, disabled }: { on: boolean; label: string; sub?: string; set: () => void; disabled?: boolean }) => {
  const { c } = useTheme();
  return <Pressy role="button" label={sub ? `${label}: ${sub}` : label} disabled={disabled} onPress={set}><View accessibilityState={{ selected: on }} style={{ minHeight: HIT, minWidth: 56, alignItems: sub ? 'flex-start' : 'center', justifyContent: 'center', paddingHorizontal: space.m, paddingVertical: sub ? space.s : 0, borderRadius: radius.inner, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? 'rgba(245,158,11,0.1)' : c.card, opacity: disabled ? 0.5 : 1 }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: on ? '600' : '400' }}>{label}</Text>{sub ? <Text style={{ color: c.text2, fontSize: type.small }}>{sub}</Text> : null}</View></Pressy>;
};
const Label = ({ t }: { t: string }) => { const { c } = useTheme(); return <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{t}</Text>; };
const white = (a: number) => `rgba(255,255,255,${a})`;
const LinkText = ({ t, label, onPress, disabled }: { t: string; label?: string; onPress: () => void; disabled?: boolean }) => <Pressy role="button" label={label ?? t} disabled={disabled} onPress={onPress}><View style={{ minHeight: HIT, justifyContent: 'center' }}><Text style={{ color: white(0.9), textDecorationLine: 'underline' }}>{t}</Text></View></Pressy>;

/** The instant estimator, step for step as on the site. A quote is a list: one device, or several of different models, each priced by the server and held.
 *  Which devices are on the list is kept on this phone (never a price), so it is there when the app opens again. */
export function Estimator({ preset, spec, path }: { preset?: string | null; spec?: { storage: string; condition: string } | null; path: string }) {
  const { c, reduce } = useTheme();
  const [cat, setCat] = useState<Catalogue | null>(null); const [site, setSite] = useState<SiteInfo | null>(null); const [loadErr, setLoadErr] = useState<string | null>(null);
  const [typeId, setTypeId] = useState(''); const [model, setModel] = useState(''); const [storage, setStorage] = useState(''); const [locked, setLocked] = useState(''); const [cond, setCond] = useState(''); const [qty, setQty] = useState(1);
  const [list, setList] = useState<QuoteList | null>(null); const [editing, setEditing] = useState<number | null>(null); const [open, setOpen] = useState(true); const [compare, setCompare] = useState(false); const [watch, setWatch] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [saved, setSaved] = useState<QuoteRef[] | null>(null); const [claim, setClaim] = useState(false); const [sent, setSent] = useState(false);
  const [picking, setPicking] = useState(false); const [find, setFind] = useState('');
  const [email, setEmail] = useState(''); const [kept, setKept] = useState(false); const [phone, setPhone] = useState(''); const [callMsg, setCallMsg] = useState(''); const [callBusy, setCallBusy] = useState(false);
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current; const filled = useRef(false);
  const load = () => { setLoadErr(null); api.catalogue().then((r) => (r.ok ? setCat(r.data) : setLoadErr(r.error))); api.get<SiteInfo>('public', '/public/site').then((r) => { if (r.ok) setSite(r.data); }); };
  useEffect(load, []);
  useEffect(() => { // open on the model of the page, once
    if (!cat || !preset || filled.current) return;
    const t = cat.types.find((x) => x.models.some((m) => m.slug === preset)); if (!t) return;
    filled.current = true; setTypeId(t.id); setModel(preset);
    if (spec && t.models.find((m) => m.slug === preset)?.storages.includes(spec.storage)) { setStorage(spec.storage); setCond(spec.condition); }
  }, [cat, preset, spec]);
  const restore = async (refs: QuoteRef[]) => { // the list of an earlier visit, priced again by the server
    const r = await api.post<QuoteList>('public', '/quote/list', { items: refs });
    if (r.ok) { setList(r.data); saveList(r.data.lines.map(refOf)); setSaved(null); setErr(''); if (!preset || r.data.lines.some((l) => l.model === preset)) setOpen(false); }
    else if (r.code === 'refused' || r.code === 'bad_request') { saveList([]); setSaved(null); setErr('Your saved list could not be opened. Please add the devices again.'); }
    else { setSaved(refs); setErr(`Your saved list is safe. ${r.error}`); }
  };
  useEffect(() => { let live = true; void loadList().then((refs) => { if (live && refs.length) void restore(refs); }); return () => { live = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (list && !reduce) { pop.setValue(0); Animated.timing(pop, { toValue: 1, duration: 240, useNativeDriver: true }).start(); } }, [list, reduce, pop]);
  if (loadErr) return <Card><Note kind="bad">{loadErr}</Note><Button kind="quiet" title="Try again" onPress={load} /></Card>;
  if (!cat) return <Card><Skeleton lines={5} /></Card>;
  const all = cat.types.flatMap((t) => t.models), models = cat.types.find((t) => t.id === typeId)?.models ?? []; const m = models.find((x) => x.slug === model), shown = models.filter((x) => x.name.toLowerCase().includes(find.trim().toLowerCase()));
  const sizes = m?.storages.length ? m.storages : m?.sizes ?? []; // no price yet: the size still goes with the question
  const ready = !!(typeId && model && cond && locked && (storage || (m && !sizes.length)));
  const progress = !open ? 3 : (typeId ? 1 : 0) + (model ? 1 : 0) + (storage && locked && cond ? 1 : 0);
  const conds = cat.conditions as Cond[], cur = conds.find((x) => x.id === cond), refs = list?.lines.map(refOf) ?? [];
  const apply = async (items: QuoteRef[], after?: () => void) => {
    if (!items.length) { saveList([]); setList(null); setClaim(false); setOpen(true); setEditing(null); setErr(''); return; }
    setBusy(true); setErr('');
    const r = await api.post<QuoteList>('public', '/quote/list', { items });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setList(r.data); saveList(r.data.lines.map(refOf)); setKept(false); after?.();
  };
  const add = () => {
    const line: QuoteRef = { model, storage: storage || null, condition: cond, carrier_locked: locked === 'locked', quantity: qty };
    void apply(editing === null ? [...refs, line] : refs.map((r, i) => (i === editing ? line : r)), () => { setOpen(false); setEditing(null); });
  };
  const ask = (line: QuoteRef | null, i: number | null) => { // the questions again: empty for one more device, or filled in to change a line
    if (line) setTypeId(cat.types.find((t) => t.models.some((x) => x.slug === line.model))?.id ?? '');
    setModel(line?.model ?? ''); setStorage(line?.storage ?? ''); setCond(line?.condition ?? ''); setLocked(line ? (line.carrier_locked ? 'locked' : 'unlocked') : ''); setQty(line?.quantity ?? 1);
    setEditing(i); setOpen(true); setErr('');
  };
  const kind = list ? kindOf(list) : 'sell', only = list?.lines.length === 1 ? list.lines[0]! : null, total = list?.total_cents ? cash(list.total_cents) : '';
  const priced = (list?.lines ?? []).filter((l) => l.unit_price_cents && l.storage);
  const watchable = [...new Map(priced.map((l) => [l.model, { model: l.model, name: l.model_name, storages: all.find((x) => x.slug === l.model)?.storages ?? [l.storage!] }])).values()];
  const call = async (now: boolean) => { setCallBusy(true); const r = await api.post<{ reply_time?: string }>('public', '/phone-box', { phone, quote_id: only?.quote_id, now, path, via: await pageRef() }); setCallBusy(false); setCallMsg(r.ok ? (now ? 'Thanks. Keep your phone near you: a person calls you in the next few minutes, from a Canadian number.' : `Thanks. A person calls you ${r.data.reply_time ?? 'soon'}, from a Canadian number.`) : r.error); };
  const step = (label: string, text: string, to: number, off: boolean) => <Pressy role="button" label={label} disabled={off} onPress={() => setQty(to)}><View style={{ width: HIT, height: HIT, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}><Text style={{ color: c.text, fontSize: type.h2 }}>{text}</Text></View></Pressy>;
  return (
    <Card>
      <View accessibilityElementsHidden style={{ flexDirection: 'row', gap: space.s }}>{[1, 2, 3].map((s) => <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: s <= progress ? c.accent : c.line }} />)}</View>
      {open && !sent ? <>
        {list ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{editing === null ? 'Add another device' : `Change ${list.lines[editing]?.model_name ?? 'this device'}`}</Text> : null}
        <Label t="Device type" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{cat.types.map((t) => <View key={t.id} style={{ flexBasis: '45%', flexGrow: 1 }}><Chip on={t.id === typeId} label={t.name} set={() => { setTypeId(t.id); setModel(''); setStorage(''); setFind(''); setPicking(true); }} /></View>)}</View>
        {typeId ? <><Label t="Model" /><Pressy label={m ? `Model: ${m.name}. Change it` : 'Choose the model'} onPress={() => { setFind(''); setPicking(true); }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: HIT, paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: m ? c.accent : c.line, backgroundColor: m ? 'rgba(245,158,11,0.1)' : c.card }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: m ? '600' : '400' }}>{m?.name ?? 'Choose the model'}</Text><Icon name="down" size={18} color={c.text2} /></View></Pressy>
        <Sheet open={picking} onClose={() => setPicking(false)} title="Choose the model">{models.length > 8 ? <SearchBox label="Search models" value={find} onChange={setFind} /> : null}
          <View>{shown.map((x, k) => <Row key={x.slug} title={x.name} trailing={x.slug === model ? 'Chosen' : undefined} last={k === shown.length - 1} onPress={() => { setModel(x.slug); setStorage(''); setPicking(false); }} />)}</View>{shown.length ? null : <P quiet>No model matches. Try fewer letters, or ask us from the Contact page.</P>}</Sheet></> : null}
        {m ? <><Label t="Storage" />{sizes.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{sizes.map((x) => <Chip key={x} on={x === storage} label={x} set={() => setStorage(x)} />)}</View> : <P quiet>Ask us for this model</P>}
          <Label t="Carrier locked?" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Chip on={locked === 'unlocked'} label="Unlocked" set={() => setLocked('unlocked')} /><Chip on={locked === 'locked'} label="Carrier locked" set={() => setLocked('locked')} /></View>
          <Label t="Condition" /><View style={{ gap: space.s }}>{conds.map((x) => <View key={x.id} style={{ gap: space.s }}><Chip on={x.id === cond} label={x.label} sub={x.summary} set={() => setCond(x.id)} />
            {x.id === cur?.id || compare ? <View style={{ backgroundColor: c.surface, borderRadius: radius.inner, padding: space.m, gap: 2 }}><Text style={{ color: c.text, fontWeight: '600' }}>{`${x.label} means`}</Text>{(x.checklist ?? []).map((t) => <Text key={t} style={{ color: c.text2, fontSize: type.small }}>{`• ${t}`}</Text>)}</View> : null}</View>)}</View>
          <Button kind="quiet" title={compare ? 'Hide the comparison' : 'Not sure? Compare the conditions'} onPress={() => setCompare(!compare)} /></> : null}
        <Label t="How many like this?" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>{step('One fewer', '-', Math.max(1, qty - 1), qty <= 1)}<View style={{ width: 96 }}><Field label="Count" value={qty ? String(qty) : ''} onChangeText={(t) => setQty(Math.min(MAX, Number(t.replace(/\D/g, '')) || 0))} onBlur={() => setQty((n) => n || 1)} keyboardType="number-pad" maxLength={4} /></View>{step('One more', '+', Math.min(MAX, qty + 1), qty >= MAX)}</View>
        <P quiet>{`Different models? Add them one by one to the same quote. From ${cat.bulk_threshold} devices our business team makes one offer for the lot.`}</P>
        <Button title={busy ? 'Working it out' : !list ? 'Get my price' : editing === null ? 'Add to my quote' : 'Save this change'} busy={busy} disabled={!ready || !qty} onPress={add} />
        {!ready ? <P quiet>Choose the device type, model, storage, carrier lock and condition to see your quote.</P> : null}
        {list ? <Button kind="quiet" title={editing === null ? 'Back to my quote' : 'Keep it as it was'} onPress={() => { setOpen(false); setEditing(null); setErr(''); }} /> : null}
      </> : null}
      {err ? <Note kind="bad">{err}</Note> : null}
      {saved ? <Button kind="quiet" title="Open my saved list" onPress={() => void restore(saved)} /> : null}
      {list && !sent ? (
        <Animated.View accessibilityLiveRegion="polite" style={{ backgroundColor: '#0F1B2D', borderRadius: radius.outer, padding: space.l, gap: space.s, opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          <Text style={{ color: white(0.7), fontSize: type.small, textTransform: 'uppercase', textAlign: 'center' }}>{list.devices === 1 ? 'Your quote' : `Your quote for ${list.devices} devices`}</Text>
          <Text style={{ color: total ? '#F59E0B' : '#FFFFFF', fontSize: total ? type.display : type.h2, fontWeight: '700', textAlign: 'center' }}>{total || `Ask us for ${list.devices === 1 ? 'this one' : 'these'}`}</Text>
          {list.lines.some((l) => l.repriced) ? <Text style={{ color: '#FFFFFF', textAlign: 'center' }}>A price had passed its last day, so it is now the price of today.</Text> : null}
          {list.lines.map((l, i) => (
            <View key={l.quote_id ?? `${l.model}${l.storage}${l.condition}${i}`} style={{ borderTopWidth: 1, borderColor: white(0.15), paddingTop: space.s }}>
              <View style={{ flexDirection: 'row', gap: space.m }}>
                <View style={{ flex: 1 }}><Text style={{ color: '#FFFFFF', fontSize: type.body, fontWeight: '600' }}>{l.model_name}{l.quantity > 1 ? ` x ${l.quantity}` : ''}</Text><Text style={{ color: white(0.7), fontSize: type.small }}>{lineDetail(l)}</Text></View>
                <View style={{ alignItems: 'flex-end' }}><Text style={{ color: l.unit_price_cents ? '#F59E0B' : '#FFFFFF', fontSize: type.body, fontWeight: '600' }}>{l.unit_price_cents ? cash(l.unit_price_cents * l.quantity) : 'Ask us'}</Text>{l.unit_price_cents && l.quantity > 1 ? <Text style={{ color: white(0.7), fontSize: type.small }}>{`${cash(l.unit_price_cents)} each`}</Text> : null}</View>
              </View>
              <View style={{ flexDirection: 'row', gap: space.xl }}><LinkText t="Change" label={`Change ${l.model_name}, ${lineDetail(l)}`} disabled={busy} onPress={() => ask(l, i)} /><LinkText t="Remove" label={`Remove ${l.model_name}, ${lineDetail(l)}`} disabled={busy} onPress={() => void apply(refs.filter((_, x) => x !== i), () => { if (editing !== null) setOpen(false); setEditing(null); })} /></View>
            </View>))}
          <Text style={{ color: white(0.7), textAlign: 'center' }}>{total ? `Held until ${list.valid_until ? dayMonth(list.valid_until) : ''}. We confirm the final offer when we inspect ${list.devices === 1 ? 'the device' : 'each device'}. ${askNote(list)}`.trim() : 'We do not have a current price online. Send it to us and a person replies with an offer.'}{kind === 'bulk' ? ` For ${list.threshold} devices or more, our business team makes one offer for the lot.` : ''}</Text>
          {!claim ? <Button kind="accent" title={kind === 'bulk' ? 'Send my list to the business team' : kind === 'ask_us' ? 'Ask for an offer' : 'Claim this offer'} onPress={() => setClaim(true)} /> : null}
          {!open ? <Button kind="quiet" title="Add another device" onPress={() => ask(null, null)} /> : null}
          {!claim && !kept && only?.quote_id && kind === 'sell' ? <View style={{ gap: space.s }}><Field label="Email me this quote" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />{isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
            <Button kind="quiet" title="Email it to me" disabled={!email.trim()} onPress={async () => { const r = await api.post('public', '/quote/keep', { quote_id: only.quote_id, email }); if (r.ok) setKept(true); else setErr(r.error); }} /></View> : null}
          {kept ? <Text style={{ color: white(0.7) }}>Saved. We will email you the quote.</Text> : null}
          {!claim && total && site?.phone_box_on ? (callMsg ? <Text style={{ color: white(0.8) }}>{callMsg}</Text> : <View style={{ gap: space.s }}>
            <Field label="Prefer a call? Your mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
            <Button kind="accent" title="Call me now" busy={callBusy} disabled={!phone.trim()} onPress={() => call(true)} /><Button kind="quiet" title="Call me back later" busy={callBusy} disabled={!phone.trim()} onPress={() => call(false)} /></View>) : null}
        </Animated.View>
      ) : null}
      {list && claim ? <FormBlock key={kind} form={leadFormFor(kind, site?.dropoff_enabled)} path={path} extra={{ items: refs }} intro={summaryOf(list)} onSent={() => { saveList([]); setSent(true); }} /> : null}
      {sent ? <Button kind="quiet" title="Start a new quote" onPress={() => { setSent(false); setClaim(false); setList(null); setKept(false); ask(null, null); }} /> : null}
      {watchable.length && site && !sent && !open ? (watch ? <View style={{ gap: space.m }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>Tell me when this price goes up</Text><PriceWatch key={watchable.map((x) => x.model).join()} devices={watchable} conditions={cat.conditions} start={{ model: priced[0]!.model, storage: priced[0]!.storage, condition: priced[0]!.condition }} agree={site.watch_consent} path={path} /></View>
        : <Button kind="quiet" title="Not ready? Tell me when this price goes up" onPress={() => setWatch(true)} />) : null}
    </Card>
  );
}
