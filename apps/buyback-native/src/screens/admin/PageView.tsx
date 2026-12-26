import { Done } from '@almash/kit/native-app/Done';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { dayWords } from '../staff/sales/logic';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Details, Empty, Field as Input, H1, Icon, Note, OverSheets, P, Pick, Pressy, PullActionsList, Reveal, Screen, ListSearch, Sheet, Skeleton, Trouble, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { useNav, useReturn } from '../../nav';
import { api } from '../../session';
import { useMoney } from '../../useMoney';
import type { Answer } from '../../api';
import { filterBlocks, firstForm, hasRows, initial, missing, payload, uploadBody, type Act, type AdminPage, type Block, type Field, type Row } from './model';
import { pickPdf, type PickedPdf } from './upload';

// One page of the Admin (or investor) portal, drawn from the server's page model: the same words, tables as rows, the same
// actions. Loading, empty, error and offline states; pull down to refresh, search, or open the first form as "New".
type Result = { ok: true; shown?: string } | { ok: false; error: string };
export type Runner = (a: Act, values: Record<string, string | number | boolean>, file?: PickedPdf | null) => Promise<Result>;
/** The Admin's runner: one POST to the write door, as the phone key's person. */
export const adminRun: Runner = async (a, values, file) => {
  if (file) {
    // a PDF goes on its own route (a file is far larger than the write door's body limit)
    const u = await api.post<{ message?: string }>('staff', '/admin/investor/upload', uploadBody(a, values as Record<string, string | boolean>, file.name, file.data));
    return u.ok ? { ok: true, shown: u.data.message } : { ok: false, error: u.error };
  }
  const r = await api.post<{ shown?: string }>('staff', '/admin/do', { action: a.key, values });
  return r.ok ? { ok: true, shown: r.data.shown } : { ok: false, error: r.error };
};

function FieldView({ f, v, set, file, pickFile }: { f: Field; v: string | boolean; set: (x: string | boolean) => void; file?: PickedPdf | null; pickFile?: () => void }) {
  const { c } = useTheme();
  if (f.kind === 'pdf') return <View style={{ gap: space.xs }}><Button title={file ? `${f.label}: ${file.name}` : f.label} kind="quiet" onPress={() => pickFile?.()} />{file ? <P quiet>This PDF is sent when you save. It must be under 20 MB.</P> : null}</View>;
  if (f.kind === 'bool') return (
    <Pressy role="button" label={f.label} onPress={() => set(!v)}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{f.label}</Text><Badge kind={v ? 'ok' : 'warn'}>{v ? 'On' : 'Off'}</Badge>
      </View>
    </Pressy>
  );
  if (f.kind === 'pick') return <Pick label={f.label} value={String(v)} options={f.options ?? []} onChange={set} />;
  const long = f.kind === 'long';
  return <Input label={f.label} value={String(v)} onChangeText={set} placeholder={f.hint} maxLength={f.max} multiline={long} numberOfLines={long ? 5 : 1} autoCapitalize="none"
    keyboardType={f.kind === 'number' ? 'numbers-and-punctuation' : f.kind === 'money' ? 'decimal-pad' : f.kind === 'email' ? 'email-address' : 'default'} style={long ? { minHeight: 110, textAlignVertical: 'top' } : undefined} />;
}

/** A form: its fields, a send button that says what is missing, the server's answer in plain words. */
function FormView({ act, run, done, compact }: { act: Act; run: Runner; done: () => void; compact?: boolean }) {
  const [v, setV] = useState(() => initial(act.fields));
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [ask, setAsk] = useState(false);
  const [file, setFile] = useState<PickedPdf | null>(null);
  const pickFile = async () => { const f = await pickPdf(); if (f === 'unreadable') setMsg({ ok: false, text: 'That file could not be read. Try another PDF.' }); else if (f) { setFile(f); setMsg(null); } };
  const gaps = missing(act.fields, v, file !== null);
  const send = async () => {
    setAsk(false); setBusy(true); setMsg(null);
    const r = await run(act, payload(act, v), file);
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setFile(null);
    success(); setMsg({ ok: true, text: `${act.done ?? 'Saved.'}${r.shown ? ` ${r.shown}` : ''}` });
    if (!act.fields?.some((f) => f.kind !== 'bool' && f.value !== undefined)) setV(initial(act.fields));
    done();
  };
  return (
    <View style={{ gap: space.m }}>
      {(act.fields ?? []).map((f) => <FieldView key={f.name} f={f} v={v[f.name] ?? ''} set={(x) => setV((s) => ({ ...s, [f.name]: x }))} file={file} pickFile={pickFile} />)}
      {gaps.length ? <P quiet>{`Still needed: ${gaps.join(', ')}.`}</P> : null}
      <Button title={act.label} kind={act.danger ? 'danger' : compact ? 'quiet' : 'primary'} busy={busy} disabled={gaps.length > 0} onPress={() => (act.confirm ? setAsk(true) : send())} />
      {msg?.ok ? <Done tap={false}>{msg.text}</Done> : msg ? <Note kind="bad">{msg.text}</Note> : null}
      {act.show && msg?.ok ? <P quiet>Copy it now: it is not shown again.</P> : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title="Are you sure?"><P>{act.confirm ?? ''}</P><Button title={act.label} kind={act.danger ? 'danger' : 'primary'} onPress={send} /></Sheet>
    </View>
  );
}

function ActButton({ act, run, done }: { act: Act; run: Runner; done: () => void }) {
  const [open, setOpen] = useState(false);
  if (act.fields?.length) return (<><Button title={act.label} kind={act.danger ? 'danger' : 'quiet'} onPress={() => setOpen(true)} /><Sheet open={open} onClose={() => setOpen(false)} title={act.label}><FormView act={act} run={run} done={() => { done(); }} compact /></Sheet></>);
  return <FormView act={act} run={run} done={done} compact />;
}

function RowView({ r, last, run, done, openDoc }: { r: Row; last: boolean; run: Runner; done: () => void; openDoc?: (item: string) => void }) {
  const { c } = useTheme(); const nav = useNav();
  const body = (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.body, fontWeight: '600' }}>{r.title}</Text>
        {r.badge ? <Badge kind={r.badge.tone === 'muted' ? 'accent' : r.badge.tone}>{r.badge.text}</Badge> : null}
      </View>
      {(r.lines ?? []).filter((l) => !/^[^:]+:\s*$/.test(l)).map((l, i) => <Text key={i} style={{ color: c.text2, fontSize: type.small }}>{dayWords(l)}</Text>)}
    </View>
  );
  const target = r.to; const doc = r.doc; const one = !target && !doc && r.acts?.length === 1 && r.acts[0]!.fields?.length ? r.acts[0]! : null; const [edit, setEdit] = useState(false);
  const f0 = one?.fields?.length === 1 ? one.fields[0]! : null, now = !f0 ? '' : f0.kind === 'bool' ? (f0.value === true || f0.value === 'true' ? 'On' : 'Off') : f0.kind === 'pick' ? f0.options?.find((o) => o.value === String(f0.value ?? ''))?.label ?? '' : String(f0.value ?? '');
  // a row with one thing to change is itself the button, as in the phone's own settings
  if (one) return (
    <View style={{ borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      <Pressy label={`${r.title}. ${one.label}`} onPress={() => setEdit(true)}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.s }}><View style={{ flex: 1 }}>{body}</View>{now ? <Text numberOfLines={1} style={{ color: c.text2, fontSize: type.small, maxWidth: 130 }}>{now}</Text> : null}<Icon name="right" size={18} color={c.text2} /></View></Pressy>
      <Sheet open={edit} onClose={() => setEdit(false)} title={r.title}><FormView act={one} run={run} done={done} /></Sheet>
    </View>);
  return (
    <View style={{ paddingVertical: space.s + 2, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line, gap: space.s }}>
      {target ? <Pressy role="link" label={r.title} onPress={() => nav.open(target)}>{body}</Pressy> : doc && openDoc ? <Pressy role="link" label={r.title} onPress={() => openDoc(doc.item)}>{body}</Pressy> : body}
      {doc && openDoc ? <Button title={doc.kind === 'link' ? 'Open deck' : 'Open PDF'} kind="quiet" onPress={() => openDoc(doc.item)} /> : null}
      {(r.acts ?? []).map((a, i) => <ActButton key={`${a.key}${i}`} act={a} run={run} done={done} />)}
    </View>
  );
}

/** The rows of one list; a long list shows its first ten and the rest one tap away. */
function RowList({ rows, ...p }: { rows: Row[]; run: Runner; done: () => void; openDoc?: (item: string) => void }) {
  const [all, setAll] = useState(false); const short = !all && rows.length > 14, shown = short ? rows.slice(0, 10) : rows;
  return <View>{shown.map((r, i) => <RowView key={`${r.title}${i}`} r={r} last={i === shown.length - 1} {...p} />)}{short ? <Button kind="quiet" title={`Show all ${rows.length}`} onPress={() => setAll(true)} /> : null}</View>;
}

/** The Settings page: its groups as a list, each one opening in place. A search shows every match at once. */
function GroupCard({ b, open, toggle, ...p }: { b: Extract<Block, { t: 'card' }>; open: boolean; toggle: () => void; run: Runner; done: () => void }) {
  const { c } = useTheme(); const n = b.blocks.reduce((k, x) => k + (x.t === 'rows' ? x.rows.length : 0), 0);
  return <Card><Pressy label={open ? `${b.title}, open` : b.title} onPress={toggle}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontSize: type.body, fontWeight: '600' }}>{b.title}</Text>{n ? <Text style={{ color: c.text2, fontSize: type.small }}>{n}</Text> : null}<View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="down" size={18} color={c.text2} /></View></View></Pressy>
    {open ? b.blocks.map((x, i) => <BlockView key={i} b={x} {...p} />) : null}</Card>;
}

function BlockView({ b, run, done, openDoc }: { b: Block; run: Runner; done: () => void; openDoc?: (item: string) => void }): ReactNode {
  const { c } = useTheme(); const nav = useNav();
  switch (b.t) {
    case 'tiles': return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {b.items.map((i) => { const inner = (<View style={{ minWidth: 150, flexGrow: 1, padding: space.m, borderRadius: 12, borderWidth: 1, borderColor: i.warn ? c.warn : c.line, backgroundColor: c.card, gap: 2 }}><Text style={{ color: c.text2, fontSize: type.small }}>{i.k}</Text><Text style={{ color: i.warn ? c.warn : c.text, fontSize: type.h2, fontWeight: '700' }}>{i.v}</Text></View>);
          const to = i.to; return to ? <Pressy key={i.k} role="link" label={i.k} onPress={() => nav.open(to)} style={{ flexGrow: 1 }}>{inner}</Pressy> : <View key={i.k} style={{ flexGrow: 1 }}>{inner}</View>; })}
      </View>);
    case 'p': return <P quiet>{dayWords(b.text)}</P>;
    case 'note': return <Note kind={b.kind}>{b.text}</Note>;
    case 'kv': return <Details rows={b.rows} />;
    case 'rows': return b.rows.length === 0 ? (b.empty ? <P quiet>{b.empty}</P> : null) : <RowList rows={b.rows} run={run} done={done} openDoc={openDoc} />;
    case 'form': return (b.act.fields?.length ?? 0) > 2 ? <ActButton act={b.act} run={run} done={done} /> : <FormView act={b.act} run={run} done={done} />;
    case 'btn': return <FormView act={b.act} run={run} done={done} compact />;
    case 'card': return <Card><Text accessibilityRole="header" style={{ color: b.warn ? c.warn : c.text, fontSize: type.h3, fontWeight: '700' }}>{b.title}</Text>{b.blocks.map((x, i) => <BlockView key={i} b={x} run={run} done={done} openDoc={openDoc} />)}</Card>;
  }
}

/** The page: loads with `load`, shows every state, and runs actions with `run` (the Admin's own runner, with money acts behind Face ID and the code). */
export function PageView({ load, run: given, openDoc, footer, note }: { load: () => Promise<Answer<AdminPage>>; run?: Runner; openDoc?: (item: string) => void; footer?: ReactNode; note?: string }) {
  const money = useMoney();
  const run = useMemo<Runner>(() => given ?? (async (a, values) => {
    if (!a.money) return adminRun(a, values);
    const r = await money.run<{ shown?: string }>('/admin/money/do', { action: a.key, values });
    return r.ok ? { ok: true, shown: r.data.shown } : { ok: false, error: r.error };
  }), [given, money.run]);
  const [state, setState] = useState<{ s: 'loading' } | { s: 'ok'; page: AdminPage } | { s: 'error'; text: string; code: string }>({ s: 'loading' });
  const [q, setQ] = useState(''); const [fresh, setFresh] = useState(false);
  const reload = useCallback(async () => {
    const r = await load();
    if (r.ok) setState({ s: 'ok', page: r.data }); else setState((x) => (x.s === 'ok' && r.code === 'offline' ? x : { s: 'error', text: r.error, code: r.code }));
  }, [load]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useReturn(() => { void reload(); });
  const page = state.s === 'ok' ? state.page : null;
  const shown = useMemo(() => (page ? filterBlocks(page.blocks, q) : []), [page, q]);
  const form = page ? firstForm(page.blocks) : null; const grouped = page?.title === 'Settings'; const [at, setAt] = useState('');
  const actions = [{ id: 'refresh', label: 'Refresh' }, ...(form ? [{ id: 'new', label: 'New' }] : [])];
  if (state.s === 'loading') return <Screen><Skeleton lines={6} /></Screen>;
  if (state.s !== 'ok') return (
    <Screen><Trouble text={state.text} code={state.code} retry={() => { setState({ s: 'loading' }); reload(); }} /></Screen>);
  const head = (
    <View style={{ gap: space.s }}>
      <H1>{state.page.title}</H1>{state.page.purpose ? <P quiet>{state.page.purpose}</P> : null}{note ? <P quiet>{note}</P> : null}
      {hasRows(state.page.blocks) || q ? <ListSearch label="Search this page" value={q} onChange={setQ} /> : null}
    </View>
  );
  return (
    <OverSheets node={money.sheet}>
      <PullActionsList data={shown} keyExtractor={(_b, i) => String(i)} header={head} actions={actions}
        onAction={(id) => { if (id === 'new') setFresh(true); else reload(); }} onRefresh={reload} ListFooterComponent={footer ? <>{footer}</> : null} pad
        ListEmptyComponent={q ? <Empty title="Nothing matches" body="Try other words." /> : <Empty title="Nothing here yet" />}
        renderItem={({ item, index }) => <Reveal i={index}>{grouped && item.t === 'card' ? <GroupCard b={item} open={!!q || at === item.title} toggle={() => setAt((x) => (x === item.title ? '' : item.title))} run={run} done={reload} /> : <BlockView b={item} run={run} done={reload} openDoc={openDoc} />}</Reveal>} />
      {form ? <Sheet open={fresh} onClose={() => setFresh(false)} title={form.act.label}><FormView act={form.act} run={run} done={() => { reload(); }} /></Sheet> : null}
    </OverSheets>
  );
}
