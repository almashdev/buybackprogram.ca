import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Card, Empty, Field as Input, H1, H2, Note, P, Pressy, PullActionsList, Reveal, Screen, Sheet, Skeleton, success, useTheme } from '../../ui';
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
  if (f.kind === 'pick') return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {(f.options ?? []).map((o) => (
          <Pressy key={o.value} label={o.label} onPress={() => set(o.value)}>
            <View style={{ paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: 999, borderWidth: 1, borderColor: v === o.value ? c.ink : c.line, backgroundColor: v === o.value ? c.ink : c.card }}>
              <Text style={{ color: v === o.value ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{o.label}</Text>
            </View>
          </Pressy>
        ))}
      </View>
    </View>
  );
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
      <Button title={act.label} kind={act.danger ? 'quiet' : compact ? 'quiet' : 'primary'} busy={busy} disabled={gaps.length > 0} onPress={() => (act.confirm ? setAsk(true) : send())} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      {act.show && msg?.ok ? <P quiet>Copy it now: it is not shown again.</P> : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title="Are you sure?"><P>{act.confirm ?? ''}</P><Button title={act.label} onPress={send} /></Sheet>
    </View>
  );
}

function ActButton({ act, run, done }: { act: Act; run: Runner; done: () => void }) {
  const [open, setOpen] = useState(false);
  if (act.fields?.length) return (<><Button title={act.label} kind="quiet" onPress={() => setOpen(true)} /><Sheet open={open} onClose={() => setOpen(false)} title={act.label}><FormView act={act} run={run} done={() => { done(); }} compact /></Sheet></>);
  return <FormView act={act} run={run} done={done} compact />;
}

function RowView({ r, run, done, openDoc }: { r: Row; run: Runner; done: () => void; openDoc?: (item: string) => void }) {
  const { c } = useTheme(); const nav = useNav();
  const body = (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.body, fontWeight: '600' }}>{r.title}</Text>
        {r.badge ? <Badge kind={r.badge.tone === 'muted' ? 'accent' : r.badge.tone}>{r.badge.text}</Badge> : null}
      </View>
      {(r.lines ?? []).map((l, i) => <Text key={i} style={{ color: c.text2, fontSize: type.small }}>{l}</Text>)}
    </View>
  );
  const target = r.to; const doc = r.doc;
  return (
    <View style={{ paddingVertical: space.m, borderBottomWidth: 1, borderColor: c.line, gap: space.s }}>
      {target ? <Pressy role="link" label={r.title} onPress={() => nav.open(target)}>{body}</Pressy> : doc && openDoc ? <Pressy role="link" label={r.title} onPress={() => openDoc(doc.item)}>{body}</Pressy> : body}
      {doc && openDoc ? <Button title={doc.kind === 'link' ? 'Open deck' : 'Open PDF'} kind="quiet" onPress={() => openDoc(doc.item)} /> : null}
      {(r.acts ?? []).map((a, i) => <ActButton key={`${a.key}${i}`} act={a} run={run} done={done} />)}
    </View>
  );
}

function BlockView({ b, run, done, openDoc }: { b: Block; run: Runner; done: () => void; openDoc?: (item: string) => void }): ReactNode {
  const { c } = useTheme(); const nav = useNav();
  switch (b.t) {
    case 'tiles': return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {b.items.map((i) => { const inner = (<View style={{ minWidth: 150, flexGrow: 1, padding: space.m, borderRadius: 12, borderWidth: 1, borderColor: i.warn ? c.warn : c.line, backgroundColor: c.card, gap: 2 }}><Text style={{ color: c.text2, fontSize: type.small }}>{i.k}</Text><Text style={{ color: i.warn ? c.warn : c.text, fontSize: type.h2, fontWeight: '700' }}>{i.v}</Text></View>);
          const to = i.to; return to ? <Pressy key={i.k} role="link" label={i.k} onPress={() => nav.open(to)} style={{ flexGrow: 1 }}>{inner}</Pressy> : <View key={i.k} style={{ flexGrow: 1 }}>{inner}</View>; })}
      </View>);
    case 'p': return <P quiet>{b.text}</P>;
    case 'note': return <Note kind={b.kind}>{b.text}</Note>;
    case 'kv': return <View style={{ gap: space.xs }}>{b.rows.map(([k, v]) => <View key={k}><Text style={{ color: c.text2, fontSize: type.small }}>{k}</Text><Text selectable style={{ color: c.text, fontSize: type.body }}>{v}</Text></View>)}</View>;
    case 'rows': return b.rows.length === 0 ? (b.empty ? <P quiet>{b.empty}</P> : null) : <View>{b.rows.map((r, i) => <RowView key={`${r.title}${i}`} r={r} run={run} done={done} openDoc={openDoc} />)}</View>;
    case 'form': return <FormView act={b.act} run={run} done={done} />;
    case 'btn': return <FormView act={b.act} run={run} done={done} compact />;
    case 'card': return <Card><Text accessibilityRole="header" style={{ color: b.warn ? c.warn : c.text, fontSize: type.h3, fontWeight: '700' }}>{b.title}</Text>{b.blocks.map((x, i) => <BlockView key={i} b={x} run={run} done={done} openDoc={openDoc} />)}</Card>;
  }
}

/** The page: loads with `load`, shows every state, and runs actions with `run` (the Admin's own runner, with money acts behind Face ID and the code). */
export function PageView({ load, run: given, openDoc, header, note }: { load: () => Promise<Answer<AdminPage>>; run?: Runner; openDoc?: (item: string) => void; header?: ReactNode; note?: string }) {
  const money = useMoney();
  const run = useMemo<Runner>(() => given ?? (async (a, values) => {
    if (!a.money) return adminRun(a, values);
    const r = await money.run<{ shown?: string }>('/admin/money/do', { action: a.key, values });
    return r.ok ? { ok: true, shown: r.data.shown } : { ok: false, error: r.error };
  }), [given, money.run]);
  const [state, setState] = useState<{ s: 'loading' } | { s: 'ok'; page: AdminPage } | { s: 'error' | 'offline'; text: string }>({ s: 'loading' });
  const [q, setQ] = useState(''); const [searching, setSearching] = useState(false); const [fresh, setFresh] = useState(false);
  const reload = useCallback(async () => {
    const r = await load();
    if (r.ok) setState({ s: 'ok', page: r.data }); else setState((x) => (x.s === 'ok' && r.code === 'offline' ? x : { s: r.code === 'offline' ? 'offline' : 'error', text: r.error }));
  }, [load]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useReturn(() => { void reload(); });
  const page = state.s === 'ok' ? state.page : null;
  const shown = useMemo(() => (page ? filterBlocks(page.blocks, q) : []), [page, q]);
  const form = page ? firstForm(page.blocks) : null;
  const actions = [{ id: 'refresh', label: 'Refresh' }, ...(form ? [{ id: 'new', label: 'New' }] : [])];
  if (state.s === 'loading') return <Screen><Skeleton lines={6} /></Screen>;
  if (state.s !== 'ok') return (
    <Screen><H2>{state.s === 'offline' ? 'You are offline' : 'This did not load'}</H2><P quiet>{state.text}</P><Button title="Try again" onPress={() => { setState({ s: 'loading' }); reload(); }} /></Screen>);
  const head = (
    <View style={{ gap: space.s, paddingBottom: space.m }}>
      {header}<H1>{state.page.title}</H1>{state.page.purpose ? <P quiet>{state.page.purpose}</P> : null}{note ? <P quiet>{note}</P> : null}
      {searching || q ? <Input label="Search this page" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" /> : null}
    </View>
  );
  return (
    <>
      <PullActionsList data={shown} keyExtractor={(_b, i) => String(i)} header={head} hasSearch={hasRows(state.page.blocks)} onSearch={() => setSearching(true)} actions={actions}
        onAction={(id) => { if (id === 'new') setFresh(true); else reload(); }} onRefresh={reload} contentContainerStyle={{ padding: space.l, gap: space.m }}
        ListEmptyComponent={q ? <Empty title="Nothing matches" body="Try other words." /> : <Empty title="Nothing here yet" />}
        renderItem={({ item, index }) => <Reveal i={index}><BlockView b={item} run={run} done={reload} openDoc={openDoc} /></Reveal>} />
      {money.sheet}
      {form ? <Sheet open={fresh} onClose={() => setFresh(false)} title={form.act.label}><FormView act={form.act} run={run} done={() => { reload(); }} /></Sheet> : null}
    </>
  );
}
