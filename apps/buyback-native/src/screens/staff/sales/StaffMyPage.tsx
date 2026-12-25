import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { choosePhoto, takePhoto } from '../../../pickers';
import { Badge, Button, Card, Details, Field, H1, Icon, Note, P, Pressy, Screen, SearchBox, Sheet, success, useTheme } from '../../../ui';
import { HIT, space, type } from '../../../theme';
import { DataPhoto } from './files';
import { Load, Section, useLoad } from './kit';
import { pageProblem, typedHandle } from './logic';

// A person's own public page (REQ-115): what /staff/my-page does on the site. The server owns the rules and gives the refusals.
type Choice = { id: string; title: string; note?: string | null };
type Data = { name: string; handle: string; origin: string; cname: string; items_title: string; choices: Choice[]; photo: string | null; plan: { note: string; cards: Array<{ name: string; price: string; mine: boolean; lines: Array<{ text: string; has: boolean }> }> };
  mine: { on: boolean; item_limit: number | null; own_domain: boolean; page: null | { handle: string; name: string; headline: string | null; bio: string | null; items: string[]; live: boolean; taken_down: boolean; taken_down_reason: string | null; domain: null | { name: string; token: string; verified: boolean; live: boolean } } } };
type Said = { ok: boolean; text: string } | null;
const Says = ({ said }: { said: Said }) => (said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.text}</Note> : null);

/** One change at a time, with the answer beside the button that made it. */
function useAct(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(''); const [said, setSaid] = useState<Said>(null);
  const send = async (key: string, path: string, body: Record<string, unknown>) => {
    setBusy(key); setSaid(null);
    const r = await api.post<{ message: string }>('staff', path, body);
    setBusy('');
    if (!r.ok) return setSaid({ ok: false, text: r.error });
    success(); setSaid({ ok: true, text: r.data.message }); await reload();
  };
  return { busy, said, setSaid, send, act: (body: Record<string, unknown> & { do: string }) => send(body.do, '/staff/my-page', body) };
}

function State({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const { open } = useNav(); const { busy, said, act } = useAct(reload); const g = d.mine.page;
  if (!g) return <Note kind="warn">Save your page first. Then you can publish it.</Note>;
  const url = g.domain?.live ? `https://${g.domain.name}` : `${d.origin}/p/${g.handle}`;
  return (
    <Section title={g.taken_down ? 'Taken down' : g.live ? 'Your page is live' : 'Your page is a draft'}>
      {g.taken_down ? <Note kind="bad">{`An Admin took your page down: ${g.taken_down_reason ?? ''}`}</Note> : <P quiet>{g.live ? url.replace(/^https?:\/\//, '') : 'Only you can see it.'}</P>}
      {g.live ? <><Button title="Share my page" onPress={() => Share.share({ message: url }).catch(() => undefined)} /><Button kind="quiet" title="Open my page" onPress={() => open(`/p/${g.handle}`)} /></> : null}
      {g.taken_down ? null : <Button kind={g.live ? 'quiet' : 'primary'} title={g.live ? 'Hide my page' : 'Publish my page'} busy={busy !== ''} onPress={() => act({ do: g.live ? 'unpublish' : 'publish' })} />}
      <Says said={said} />
    </Section>
  );
}

function PhotoCard({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const { busy, said, setSaid, send, act } = useAct(reload);
  const add = async (from: () => ReturnType<typeof choosePhoto>) => { const f = await from(); if (!f) return; if (!f.base64) return setSaid({ ok: false, text: 'That photo could not be read. Choose another one.' }); await send('photo', '/staff/my-page/photo', { data: f.base64, name: f.name }); };
  return (
    <Section title="Photo">
      {d.photo ? <View style={{ width: 144 }}><DataPhoto key={d.photo} path={`/staff/my-page-photo?v=${d.photo}`} alt="Your photo now" /></View> : <P quiet>{d.mine.page ? 'A clear photo of your face helps people write to you.' : 'Save your page first, then add a photo.'}</P>}
      {d.mine.page ? <><Button kind="quiet" title={d.photo ? 'Choose another photo' : 'Choose a photo'} busy={busy === 'photo'} onPress={() => add(choosePhoto)} /><Button kind="quiet" title="Take a photo" disabled={busy !== ''} onPress={() => add(takePhoto)} /></> : null}
      {d.photo ? <Button kind="quiet" title="Remove the photo" disabled={busy !== ''} onPress={() => act({ do: 'photo_off' })} /> : null}
      <Says said={said} />
    </Section>
  );
}

function Editor({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const g = d.mine.page, limit = d.mine.item_limit, now = new Set(d.choices.map((c) => c.id));
  const [f, setF] = useState(() => ({ name: g?.name ?? d.name, handle: g?.handle ?? d.handle, headline: g?.headline ?? '', bio: g?.bio ?? '', items: (g?.items ?? []).filter((i) => now.has(i)) }));
  const [pick, setPick] = useState(false); const [q, setQ] = useState(''); const { busy, said, setSaid, act } = useAct(reload); const { c } = useTheme();
  const set = (k: 'name' | 'headline' | 'bio') => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const flip = (id: string) => setF((x) => ({ ...x, items: x.items.includes(id) ? x.items.filter((i) => i !== id) : [...x.items, id] }));
  const save = () => { const p = { ...f, handle: f.handle.replace(/-+$/, '') }, bad = pageProblem(p, limit); if (bad) return setSaid({ ok: false, text: bad }); return act({ do: 'save', ...p }); };
  const count = limit === null ? `${f.items.length} chosen` : `${f.items.length} of ${limit} chosen`, find = q.trim().toLowerCase(), shown = d.choices.filter((x) => x.title.toLowerCase().includes(find));
  return (
    <Section title="What people see">
      <Field label="Name" value={f.name} onChangeText={set('name')} maxLength={80} />
      {g?.live ? <Details rows={[['Page address', `/p/${f.handle}`]]} /> : <Field label="Page address" value={f.handle} onChangeText={(v) => setF((x) => ({ ...x, handle: typedHandle(v) }))} autoCapitalize="none" autoCorrect={false} maxLength={30} />}
      <P quiet>{g?.live ? 'Hide the page to change its address.' : `${d.origin.replace(/^https?:\/\//, '')}/p/${f.handle || 'your-name'}`}</P>
      <Field label="Headline" value={f.headline} onChangeText={set('headline')} maxLength={120} />
      <Field label="About you" value={f.bio} onChangeText={set('bio')} multiline numberOfLines={5} maxLength={2000} />
      <Button kind="quiet" title={`${d.items_title}: ${count}`} onPress={() => setPick(true)} />
      <Button title="Save" busy={busy === 'save'} onPress={save} />
      <Says said={said} />
      <Sheet open={pick} onClose={() => setPick(false)} title={count}>
        <SearchBox label="Find a device" value={q} onChange={setQ} />
        {shown.length ? shown.map((x) => { const on = f.items.includes(x.id), full = !on && limit !== null && f.items.length >= limit; return (
          <Pressy key={x.id} label={`${x.title}, ${on ? 'chosen' : 'not chosen'}`} disabled={full} onPress={() => flip(x.id)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT, opacity: full ? 0.5 : 1 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.text2, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="tick" size={16} color={c.onInk} /> : null}</View>
              <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: type.body }}>{x.title}</Text>{x.note ? <Text style={{ color: c.text2, fontSize: type.small }}>{x.note}</Text> : null}</View>
            </View>
          </Pressy>); }) : <P quiet>No device has that name.</P>}
        <Button title="Done" onPress={() => setPick(false)} />
      </Sheet>
    </Section>
  );
}

function Domain({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const at = d.mine.page?.domain; const [v, setV] = useState(at?.name ?? ''); const { busy, said, act } = useAct(reload);
  if (!d.mine.own_domain || !d.mine.page) return null; // the plan cards say what Pro has
  return (
    <Section title="Your own web address">
      <Field label="Domain" value={v} onChangeText={setV} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={253} placeholder="www.example.com" />
      <Button kind="quiet" title="Save the domain" busy={busy === 'domain'} onPress={() => act({ do: 'domain', domain: v })} /><Says said={said} />
      {at ? <Note kind={at.live ? 'ok' : 'warn'}>{at.live ? `Your page is live at ${at.name}.` : at.verified ? `${at.name} is proven. It opens when your page is live.` : 'Add these two records where you bought the domain. We check every few minutes.'}</Note> : null}
      {at && !at.verified ? <Details rows={[['CNAME', at.name], ['Points to', d.cname], ['TXT', `_page-verify.${at.name}`], ['Value', at.token]]} /> : null}
    </Section>
  );
}

function Plans({ d }: { d: Data }) {
  const { c } = useTheme();
  return (
    <Section title="Your plan">
      <P quiet>{d.plan.note}</P>
      {d.plan.cards.map((p) => (
        <Card key={p.name}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{`${p.name}, ${p.price}`}</Text>{p.mine ? <Badge kind="ok">Your plan</Badge> : null}</View>
          {p.lines.map((l) => <View key={l.text} accessible accessibilityLabel={`${l.has ? 'Included' : 'Not included'}: ${l.text}`} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}><Icon name={l.has ? 'tick' : 'close'} size={16} color={l.has ? c.text : c.text2} /><Text style={{ flex: 1, color: l.has ? c.text : c.text2, fontSize: type.body }}>{l.text}</Text></View>)}
        </Card>))}
    </Section>
  );
}

export function StaffMyPage() {
  const s = useLoad<Data>('/staff/my-page');
  return (
    <Load s={s}>{(d) => (
      <Screen onRefresh={s.reload}>
        <H1>My page</H1>
        <P quiet>Your own page on the site, with today&apos;s prices and a form. A person who writes or asks for a quote after a visit becomes your lead at once.</P>
        {d.mine.on ? null : <Note kind="warn">Staff pages are off right now. An Admin can turn them on.</Note>}
        <State d={d} reload={s.reload} /><Editor d={d} reload={s.reload} /><PhotoCard d={d} reload={s.reload} /><Domain d={d} reload={s.reload} /><Plans d={d} />
      </Screen>)}
    </Load>
  );
}
