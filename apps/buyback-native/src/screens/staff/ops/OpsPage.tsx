import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Share, Switch, Text, View } from 'react-native';
import { api } from '../../../session';
import { useMoney } from '../../../useMoney';
import { useNav, useReturn } from '../../../nav';
import { Badge, Button, Card, Empty, Field, H1, H2, Note, P, Photo, Pressy, PullActionsList, Reveal, Row, Sheet, Skeleton, success, useTheme } from '../../../ui';
import { space } from '../../../theme';
import { PdfButtons, PhotoAdd, PhotoRemove, useChanged } from './files';
import { actValues, doPath, filterBlocks, missing, pagePath, type Act, type Block, type Img, type Item, type Page } from './model';

// One screen for every staff page that is made of words, tables, lists and forms (Money, Payouts, Disputes and the rest). The
// server builds the page from the same database read as the website page; this draws it with the shared native components.
// States: loading (Skeleton), error and offline (with Try again), empty (the site's wording), pull down for refresh, search,
// New (the page's main form) and Filter (its views or months).

const confirm = (text: string) => new Promise<boolean>((res) => Alert.alert('Are you sure?', text, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: 'Yes', onPress: () => res(true) }]));
const cache = new Map<string, string>();

function Pic({ img }: { img: Img }) {
  const [uri, setUri] = useState<string | null>(cache.get(img.id) ?? null); const [err, setErr] = useState(false);
  useEffect(() => {
    if (uri) return; let live = true;
    api.get<{ uri: string }>('staff', `/staff/ops/file/${encodeURIComponent(img.id)}${img.shop ? '?shop=1' : ''}`).then((r) => { if (!live) return; if (r.ok) { cache.set(img.id, r.data.uri); setUri(r.data.uri); } else setErr(true); });
    return () => { live = false; };
  }, [img.id, img.shop, uri]);
  if (err) return <P quiet>The picture could not be loaded.</P>;
  return <Photo uri={uri} alt={img.alt} />;
}

function Control({ f, v, set }: { f: NonNullable<Act['fields']>[number]; v: string | boolean | undefined; set: (x: string | boolean) => void }) {
  const { c } = useTheme();
  if (f.kind === 'bool') return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{f.label}</Text><Switch value={v === true} onValueChange={set} accessibilityLabel={f.label} /></View>;
  if (f.kind === 'pick') return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text2, fontWeight: '600', fontSize: 13 }}>{f.label}</Text>
      {(f.options ?? []).map((o) => <Pressy key={o.value} label={o.label} onPress={() => set(o.value)}><View style={{ borderWidth: 1, borderColor: v === o.value ? c.ink : c.line, borderRadius: 10, padding: space.m, backgroundColor: v === o.value ? c.surface : c.card }}><Text style={{ color: c.text }}>{o.label}{v === o.value ? ' (chosen)' : ''}</Text></View></Pressy>)}
    </View>
  );
  return <Field label={f.label} value={typeof v === 'string' ? v : ''} onChangeText={set} placeholder={f.hint} multiline={f.kind === 'long'} keyboardType={f.kind === 'money' ? 'decimal-pad' : f.kind === 'int' ? 'number-pad' : 'default'} autoCapitalize={f.kind === 'text' || f.kind === 'long' ? 'sentences' : 'none'} autoCorrect={false} />;
}

function ActSheet({ act, onClose, onDone, post }: { act: Act | null; onClose: () => void; onDone: (m: string) => void; post: (a: Act, values: Record<string, string | number | boolean>) => ReturnType<typeof api.post> }) {
  const [typed, setTyped] = useState<Record<string, string | boolean>>({}); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { const t: Record<string, string | boolean> = {}; for (const f of act?.fields ?? []) if (f.value !== undefined) t[f.key] = f.value; setTyped(t); setErr(null); }, [act]);
  if (!act) return null;
  const send = async () => {
    const m = missing(act, typed); if (m) return setErr(m);
    if (act.confirm && !(await confirm(act.confirm))) return;
    setBusy(true); const r = await post(act, actValues(act, typed)); setBusy(false);
    if (!r.ok) return setErr(r.error);
    success(); onDone(act.done);
  };
  return (
    <Sheet open onClose={onClose} title={act.label}>
      {(act.fields ?? []).map((f) => <Control key={f.key} f={f} v={typed[f.key]} set={(x) => setTyped((t) => ({ ...t, [f.key]: x }))} />)}
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title={act.label} kind={act.kind === 'quiet' ? 'quiet' : act.kind === 'primary' ? 'accent' : 'primary'} busy={busy} onPress={send} />
    </Sheet>
  );
}

function ItemCard({ it, i, run }: { it: Item; i: number; run: (a: Act) => void }) {
  const { open } = useNav();
  return (
    <Reveal i={i}>
      <Card>
        <Text accessibilityRole="header" style={{ fontWeight: '700', fontSize: 16 }}>{it.title}</Text>
        {(it.badges ?? []).map((b) => (b.tone === 'quiet' ? <P key={b.text} quiet>{b.text}</P> : <Badge key={b.text} kind={b.tone}>{b.text}</Badge>))}
        {(it.lines ?? []).map((l, n) => <P key={n} quiet>{l}</P>)}
        {(it.images ?? []).map((m) => <View key={m.id} style={{ gap: space.s }}><Pic img={m} />{m.shop && it.photoFor ? <PhotoRemove id={m.id} /> : null}</View>)}
        {it.photoFor ? <PhotoAdd itemId={it.photoFor} /> : null}
        {it.to ? <Button kind="quiet" title="Open" onPress={() => open(it.to!)} /> : null}
        {(it.acts ?? []).map((a) => <Button key={a.name + a.label} title={a.label} kind={a.kind === 'primary' ? 'accent' : a.kind === 'quiet' ? 'quiet' : 'primary'} onPress={() => run(a)} />)}
      </Card>
    </Reveal>
  );
}

function BlockView({ b, run }: { b: Block; run: (a: Act) => void }) {
  const { c } = useTheme();
  const head = (t?: string) => (t ? <H2>{t}</H2> : null);
  switch (b.t) {
    case 'tiles': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((t, i) => <View key={t.k} style={{ flexGrow: 1, flexBasis: '45%' }}><Reveal i={i}><Card><P quiet>{t.k}</P><Text style={{ fontSize: 20, fontWeight: '700', color: t.warn ? c.warn : c.text }}>{t.v}</Text></Card></Reveal></View>)}</View>;
    case 'kv': return <View style={{ gap: space.s }}>{head(b.title)}<Card>{b.rows.filter(([, v]) => v !== '').map(([k, v]) => <Row key={k} title={v} detail={k} />)}</Card></View>;
    case 'text': return <View style={{ gap: space.s }}>{head(b.title)}<P>{b.text}</P></View>;
    case 'note': return <Note kind={b.kind}>{b.text}</Note>;
    case 'form': return <Card><H2>{b.title}</H2>{b.intro ? <P quiet>{b.intro}</P> : null}<Button title={b.act.label} kind={b.act.kind === 'primary' ? 'accent' : 'primary'} onPress={() => run(b.act)} /></Card>;
    case 'images': return <View style={{ gap: space.s }}>{head(b.title)}{b.images.length ? b.images.map((m) => <Pic key={m.id} img={m} />) : <P quiet>{b.empty}</P>}</View>;
    case 'table': return (
      <View style={{ gap: space.s }}>{head(b.title)}
        {b.rows.length ? <Card>{b.rows.map((r, n) => <Row key={n} title={r[0] ?? ''} detail={r.slice(1).map((x, k) => (x ? `${b.head[k + 1]}: ${x}` : '')).filter(Boolean).join(' · ')} />)}</Card> : <P quiet>{b.empty}</P>}
      </View>
    );
    case 'list': return (
      <View style={{ gap: space.s }}>{head(b.title)}
        {b.items.length ? b.items.map((it, i) => <ItemCard key={it.key} it={it} i={i} run={run} />) : b.empty ? <P quiet>{b.empty}</P> : null}
      </View>
    );
  }
}

export function OpsPage({ name, query = {}, id, footer }: { name: string; query?: Record<string, string>; id?: string; footer?: ReactNode }) {
  const { c } = useTheme();
  const [q, setQ] = useState<Record<string, string>>(query);
  const [page, setPage] = useState<Page | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null); const [act, setAct] = useState<Act | null>(null);
  const money = useMoney();
  const post = (a: Act, values: Record<string, string | number | boolean>) => (a.money ? money.run(doPath(a), { name: a.name, values }) : api.post('staff', doPath(a), { name: a.name, values }));
  const [search, setSearch] = useState(''); const [showSearch, setShowSearch] = useState(false); const [filter, setFilter] = useState(false);
  const load = useCallback(async (nq: Record<string, string>) => {
    const r = await api.get<Page>('staff', pagePath(name, { ...nq, id }));
    if (r.ok) { setPage(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' });
  }, [name, id]);
  useEffect(() => { load(q); }, [load, q]);
  useChanged(() => { load(q); });
  useReturn(() => { load(q); });
  const run = (a: Act) => {
    if ((a.fields ?? []).length) return setAct(a);
    (async () => {
      if (a.confirm && !(await confirm(a.confirm))) return;
      const r = await post(a, actValues(a, {}));
      if (r.ok) { success(); setMsg(a.done); load(q); } else setMsg(r.error);
    })();
  };
  const prim = page?.primary ? (page.blocks.find((b) => b.t === 'form' && b.title === page.primary) as Extract<Block, { t: 'form' }> | undefined) : undefined;
  const actions = [...(prim ? [{ id: 'new', label: 'New' }] : []), ...(page?.tabs ? [{ id: 'filter', label: 'Filter' }] : []), ...(page?.share?.length ? [{ id: 'share', label: 'Share' }] : [])];
  const onAction = (a: string) => { if (a === 'new' && prim) run(prim.act); else if (a === 'filter') setFilter(true); else if (a === 'share' && page?.share?.[0]) void Share.share({ message: page.share[0].text, title: page.share[0].filename }); };
  const header = (
    <View style={{ gap: space.m, padding: space.l, paddingBottom: space.s }}>
      {page ? <><H1>{page.title}</H1>{page.purpose ? <P quiet>{page.purpose}</P> : null}</> : null}
      {page?.tabs ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {page.tabs.items.map((t) => <Pressy key={t.value} role="tab" label={t.label} onPress={() => setQ((x) => ({ ...x, [page.tabs!.param]: t.value }))}><Text style={{ color: t.value === page.tabs!.current ? c.ink : c.text2, fontWeight: t.value === page.tabs!.current ? '700' : '500', textDecorationLine: t.value === page.tabs!.current ? 'underline' : 'none', paddingHorizontal: space.s }}>{t.label}</Text></Pressy>)}
        </View>
      ) : null}
      <PdfButtons pdfs={page?.pdfs} />
      {page?.share?.map((s) => <Button key={s.filename} kind="quiet" title={s.label} onPress={() => Share.share({ message: s.text, title: s.filename })} />)}
      {showSearch ? <Field label="Search" value={search} onChangeText={setSearch} autoCorrect={false} autoCapitalize="none" /> : null}
      {msg ? <Note kind="ok">{msg}</Note> : null}
    </View>
  );
  if (!page && !err) return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Skeleton lines={5} /></View>;
  if (!page && err) return <View style={{ flex: 1, padding: space.l, gap: space.m, backgroundColor: c.bg }}><Empty title={err.offline ? 'You are offline' : 'This did not load'} body={err.text} /><Button title="Try again" onPress={() => load(q)} /></View>;
  const blocks = filterBlocks(page!.blocks, search);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<Block> data={blocks} keyExtractor={(_b, i) => String(i)} header={header} actions={actions} onAction={onAction} onRefresh={() => load(q)} hasSearch onSearch={() => setShowSearch((s) => !s)}
        renderItem={({ item }) => <View style={{ paddingHorizontal: space.l, paddingVertical: space.s }}><BlockView b={item} run={run} /></View>}
        ListEmptyComponent={search ? <Empty title="No match" body="Try other words." /> : null} ListFooterComponent={<View style={{ padding: space.l, gap: space.m }}>{err ? <><Note kind="bad">{err.text}</Note><Button kind="quiet" title="Try again" onPress={() => load(q)} /></> : null}{footer}<View style={{ height: space.xxl }} /></View>} />
      <ActSheet act={act} post={post} onClose={() => setAct(null)} onDone={(m) => { setAct(null); setMsg(m); load(q); }} />
      {money.sheet}
      <Sheet open={filter} onClose={() => setFilter(false)} title="Show">
        {page?.tabs?.items.map((t) => <Button key={t.value} kind={t.value === page.tabs!.current ? 'primary' : 'quiet'} title={t.label} onPress={() => { setQ((x) => ({ ...x, [page.tabs!.param]: t.value })); setFilter(false); }} />)}
      </Sheet>
    </View>
  );
}
