import { moneyKeys } from '../../../keyboards';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Share, Switch, Text, View } from 'react-native';
import { api } from '../../../session';
import { useMoney } from '../../../useMoney';
import { useNav, useReturn } from '../../../nav';
import { Badge, Button, Card, Chips, DateField, Details, Empty, Field, H1, H2, Note, OverSheets, P, Photo, Pick, PullActionsList, Reveal, Row, Screen, ListSearch, Sheet, Skeleton, Toast, Trouble, success, useTheme } from '../../../ui';
import { space } from '../../../theme';
import { dayWords } from '../sales/logic';
import { later } from '../../../uploads';
import { PdfButtons, PhotoAdd, PhotoRemove, ReceiptPart, useChanged } from './files';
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
  return <Photo whole uri={uri} alt={img.alt} failed={err} />;
}

function Control({ f, v, set }: { f: NonNullable<Act['fields']>[number]; v: string | boolean | undefined; set: (x: string | boolean) => void }) {
  const { c } = useTheme();
  if (f.kind === 'bool') return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{f.label}</Text><Switch style={{ alignSelf: 'center' }} value={v === true} onValueChange={set} accessibilityLabel={f.label} /></View>;
  if (f.kind === 'pick') return <Pick label={f.label} value={String(v ?? '')} options={f.options ?? []} onChange={set} />;
  if (f.kind === 'date') return <DateField label={f.label} value={typeof v === 'string' ? v : ''} set={set} required={f.required} />;
  return <Field label={f.label} value={typeof v === 'string' ? v : ''} onChangeText={set} placeholder={f.hint} multiline={f.kind === 'long'} keyboardType={f.kind === 'money' ? moneyKeys(f.label) : f.kind === 'int' ? 'number-pad' : 'default'} autoCapitalize={f.kind === 'text' || f.kind === 'long' ? 'sentences' : 'none'} autoCorrect={false} />;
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
      <Button title={act.label} kind={act.kind === 'primary' ? 'accent' : act.kind ?? 'primary'} busy={busy} onPress={send} />
    </Sheet>
  );
}

/** The lines of a card: "Name: value" lines as a small table, the others as text, in their order. */
function Lines({ lines }: { lines: string[] }) {
  const out: ReactNode[] = []; let kv: Array<[string, string]> = [];
  const flush = () => { if (kv.length) { out.push(<Details key={out.length} rows={kv} />); kv = []; } };
  for (const l of lines.map(dayWords)) { const m = /^([^:.]{2,32}): (.{1,60})$/.exec(l); if (m && !/^\w{3} \d+, \d+/.test(l)) kv.push([m[1]!, m[2]!]); else { flush(); out.push(<P key={out.length} quiet>{l}</P>); } }
  flush(); return <>{out}</>;
}

function ItemCard({ it, i, run }: { it: Item; i: number; run: (a: Act) => void }) {
  const { open } = useNav(); const { c } = useTheme();
  return (
    <Reveal i={i}>
      <Card>
        <Text accessibilityRole="header" style={{ fontWeight: '700', fontSize: 16, color: c.text }}>{it.title}</Text>
        {(it.badges ?? []).map((b) => (b.tone === 'quiet' ? <P key={b.text} quiet>{b.text}</P> : <Badge key={b.text} kind={b.tone}>{b.text}</Badge>))}
        <Lines lines={it.lines ?? []} />
        {(it.images ?? []).map((m) => <View key={m.id} style={{ gap: space.s }}><Pic img={m} />{m.shop && it.photoFor ? <PhotoRemove id={m.id} /> : null}</View>)}
        {it.photoFor ? <PhotoAdd itemId={it.photoFor} already={(it.images ?? []).filter((m) => m.shop).length} max={it.photoMax ?? 8} /> : null}
        {it.receipt ? <ReceiptPart expense={it.receipt.expense} doc={it.receipt.doc} /> : null}
        {it.to ? <Button kind="quiet" title="Open" onPress={() => open(it.to!)} /> : null}
        {(it.acts ?? []).map((a) => <Button key={a.name + a.label} title={a.label} kind={a.kind === 'primary' ? 'accent' : a.kind ?? (it.acts!.some((x) => x.kind === 'primary') ? 'quiet' : 'primary')} onPress={() => run(a)} />)}
      </Card>
    </Reveal>
  );
}

function BlockView({ b, run }: { b: Block; run: (a: Act) => void }) {
  const { c } = useTheme();
  const head = (t?: string) => (t ? <H2>{t}</H2> : null);
  switch (b.t) {
    case 'tiles': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((t, i) => <View key={t.k} style={{ flexGrow: 1, flexBasis: '45%' }}><Reveal i={i}><Card><P quiet>{t.k}</P><Text style={{ fontSize: 20, fontWeight: '700', color: t.warn ? c.warn : c.text }}>{t.v}</Text></Card></Reveal></View>)}</View>;
    case 'kv': return <View style={{ gap: space.s }}>{head(b.title)}<Card><Details rows={b.rows} /></Card></View>;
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
  const [page, setPage] = useState<Page | null>(null); const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null); const [act, setAct] = useState<Act | null>(null);
  const money = useMoney();
  const post = (a: Act, values: Record<string, string | number | boolean>) => (a.money ? money.run(doPath(a), { name: a.name, values }) : api.post('staff', doPath(a), { name: a.name, values }));
  const [search, setSearch] = useState('');
  const load = useCallback(async (nq: Record<string, string>) => {
    const r = await api.get<Page>('staff', pagePath(name, { ...nq, id }));
    if (r.ok) { setPage(r.data); setErr(null); } else setErr({ text: r.error, code: r.code });
  }, [name, id]);
  useEffect(() => { load(q); }, [load, q]);
  useChanged(() => { load(q); });
  useReturn(() => { load(q); });
  const run = (a: Act) => {
    if ((a.fields ?? []).length) return setAct(a);
    (async () => {
      if (a.confirm && !(await confirm(a.confirm))) return;
      // a device is listed only with its photos: with some still on their way the listing waits for them
      const id = String(a.values?.id ?? ''), wait = a.name === 'resale_status' && a.values?.to === 'listed' ? later({ id, path: doPath(a), body: { name: a.name, values: actValues(a, {}) }, waits: [`shop:${id}`], label: 'Shop device', href: '/staff/shop' }) : null;
      if (wait) return setMsg(wait.text);
      const r = await post(a, actValues(a, {}));
      if (r.ok) { success(); setMsg(a.done); load(q); } else setMsg(r.error);
    })();
  };
  const prim = page?.primary ? (page.blocks.find((b) => b.t === 'form' && b.title === page.primary) as Extract<Block, { t: 'form' }> | undefined) : undefined;
  const actions = [...(prim ? [{ id: 'new', label: 'New' }] : []), ...(page?.share?.length ? [{ id: 'share', label: 'Share' }] : [])];
  const onAction = (a: string) => { if (a === 'new' && prim) run(prim.act); else if (a === 'share' && page?.share?.[0]) void Share.share({ message: page.share[0].text, title: page.share[0].filename }); };
  // the page of one record has no search: beside its list there would be two, and the list keeps its own
  const many = !id && (page?.blocks ?? []).reduce((n, b) => n + (b.t === 'list' ? b.items.length : b.t === 'table' ? b.rows.length : 0), 0) > 8;
  const header = (
    <View style={{ gap: space.m, padding: space.l, paddingBottom: space.s }}>
      {page ? <><H1>{page.title}</H1>{page.purpose ? <P quiet>{dayWords(page.purpose)}</P> : null}</> : null}
      {page?.tabs ? (
        <Chips items={page.tabs.items.map((t) => ({ id: t.value, label: t.label }))} value={page.tabs.current} onPick={(v) => setQ((x) => ({ ...x, [page.tabs!.param]: v }))} />
      ) : null}
      <PdfButtons pdfs={page?.pdfs} />
      {page?.share?.map((s) => <Button key={s.filename} kind="quiet" title={s.label} onPress={() => Share.share({ message: s.text, title: s.filename })} />)}
      {many || search ? <ListSearch label="Search this page" value={search} onChange={setSearch} /> : null}
    </View>
  );
  if (!page && !err) return <Screen><Skeleton lines={5} /></Screen>;
  if (!page && err) return <Screen><Trouble text={err.text} code={err.code} retry={() => load(q)} /></Screen>;
  const blocks = filterBlocks(page!.blocks, search);
  return (
    <OverSheets node={money.sheet}><View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<Block> data={blocks} keyExtractor={(_b, i) => String(i)} header={header} actions={actions} onAction={onAction} onRefresh={() => load(q)}
        renderItem={({ item }) => <View style={{ paddingHorizontal: space.l, paddingVertical: space.s }}><BlockView b={item} run={run} /></View>}
        ListEmptyComponent={search ? <Empty title="No match" body="Try other words." /> : null} ListFooterComponent={<View style={{ padding: space.l, gap: space.m }}>{err ? <><Note kind="bad">{err.text}</Note><Button kind="quiet" title="Try again" onPress={() => load(q)} /></> : null}{footer}<View style={{ height: space.xxl }} /></View>} />
      <ActSheet act={act} post={post} onClose={() => setAct(null)} onDone={(m) => { setAct(null); setMsg(m); load(q); }} />
      <Toast text={msg} clear={() => setMsg(null)} />
    </View></OverSheets>
  );
}
