import { moneyKeys } from '../../../keyboards';
import { Done } from '@almash/kit/native-app/Done';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSavedFields } from '@almash/kit/native-app/useSavedFields';
import { AppState, Switch, Text, View } from 'react-native';
import type { ApiCode } from '@almash/kit/native-app/api-core';
import { api } from '../../../session';
import { useIsFocused, useNav, useReturn } from '../../../nav';
import { Badge, Button, Card, Chips, DateField, DayTime, Details, Empty, Field, Note, P, Pick, PullActionsList, Reveal, Row, Screen, ListSearch, Sheet, Skeleton, Trouble, success, useTheme } from '../../../ui';
import { HIT, radius, space, type } from '../../../theme';

// Shared pieces of the Sales desk screens: one loader with polling, the load states, action forms, tiles and filters.
export type Opt = { value: string; label: string };
export type FieldDef = { k: string; label: string; kind: 'text' | 'long' | 'cents' | 'int' | 'bool' | 'pick' | 'date' | 'datetime'; max?: number; required?: boolean; options?: Opt[]; init?: string | boolean; hint?: string };
export type ActionDef = { name: string; label: string; hidden: Record<string, string>; fields: FieldDef[]; done: string; confirm?: string; variant?: 'primary' | 'ghost' | 'danger'; values: Record<string, string> };

/** Load a staff endpoint. `poll` (ms) refreshes it while the app is in front: chats and the unanswered list use it for live updates. */
export function useLoad<T>(path: string, poll = 0) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [code, setCode] = useState<ApiCode | null>(null); const [busy, setBusy] = useState(true);
  const on = useRef(true); const at = useRef(''); const front = useIsFocused();
  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setBusy(true);
    const r = await api.get<T>('staff', path);
    if (!on.current) return;
    setBusy(false);
    if (r.ok) { at.current = path; setData(r.data); setErr(null); setCode(null); } else if (!quiet || at.current !== path) { if (at.current !== path) setData(null); setErr(r.error); setCode(r.code); }
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  // a changed filter keeps the last rows on the screen until the new ones are here
  useEffect(() => { on.current = true; setErr(null); Promise.resolve().then(() => reload()); return () => { on.current = false; }; }, [reload]);
  useEffect(() => {
    if (!poll || !front) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!t) t = setInterval(() => { reload(true); }, poll); };
    const stop = () => { if (t) { clearInterval(t); t = null; } };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { reload(true); start(); } else stop(); });
    return () => { stop(); sub.remove(); };
  }, [poll, reload, front]);
  useReturn(() => { void reload(true); });
  return { data, err, code, busy, reload: () => reload(false) };
}

/** A value once the person has stopped typing it. */
export function useSettled(v: string, ms = 350): string { const [s, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v, ms]); return s; }

/** The four states of every screen: loading, error (with "no connection" in plain words), the content. Empty is the content's job. */
export function Load<T>({ s, children }: { s: ReturnType<typeof useLoad<T>>; children: (d: T) => ReactNode }) {
  if (s.data) return <>{children(s.data)}</>;
  if (s.err) return <Screen><Trouble text={s.err} code={s.code ?? undefined} retry={s.reload} /></Screen>;
  return <Screen><Skeleton lines={5} /></Screen>;
}

export function Tiles({ items }: { items: Array<{ k: string; v: string | number; to?: string; warn?: boolean }> }) {
  const { c } = useTheme(); const { open } = useNav();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((i, n) => (
        <View key={i.k} style={{ flexGrow: 1, flexBasis: '45%' }}>
          <Reveal i={n}>
            <Card onPress={i.to ? () => open(i.to!) : undefined}>
              <Text style={{ color: c.text2, fontSize: type.small }}>{i.k}</Text>
              <Text style={{ color: i.warn ? c.warn : c.text, fontSize: type.h2, fontWeight: '700' }}>{String(i.v)}</Text>
            </Card>
          </Reveal>
        </View>
      ))}
    </View>
  );
}

export function Section({ title, children, warn }: { title: string; children: ReactNode; warn?: boolean }) {
  const { c } = useTheme();
  return <Card><Text accessibilityRole="header" style={{ color: warn ? c.warn : c.text, fontSize: type.h2, fontWeight: '600' }}>{title}</Text>{children}</Card>;
}

export function Tone({ children, tone }: { children: ReactNode; tone?: 'hot' | 'warm' | 'ok' | 'bad' | 'muted' }) {
  return <Badge kind={tone === 'hot' ? 'warn' : tone === 'warm' ? 'accent' : tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : 'accent'}>{children}</Badge>;
}
export const intent = (level: string, score: number) => <Tone tone={level === 'hot' ? 'hot' : level === 'warm' ? 'warm' : 'muted'}>{`${level} ${score}`}</Tone>;

/** One staff action as the website's form: its inputs, its button and the answer beside it. The server owns the list of actions; the database owns who may. */
export function ActionForm({ a, onDone, values, quiet, later }: { a: ActionDef; /** a step that needs photos still on their way: what to say, or null to send it now */ later?: (body: unknown) => { ok: boolean; text: string } | null; onDone?: (r: Record<string, unknown>) => void; values?: Record<string, string>; quiet?: boolean }) {
  const init = () => Object.fromEntries(a.fields.map((f) => [f.k, f.kind === 'bool' ? !!f.init : String(f.init ?? '')]));
  const [v, setV] = useState<Record<string, string | boolean>>(init); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [ask, setAsk] = useState(false);
  useSavedFields(init(), setV);
  const { c } = useTheme();
  const missing = a.fields.filter((f) => f.required && f.kind !== 'bool' && String(v[f.k] ?? '').trim() === '').map((f) => f.label);
  const run = async () => {
    setAsk(false);
    const body = { name: a.name, hidden: { ...a.values, ...(values ?? {}) }, values: v }, wait = later?.(body);
    if (wait) return setMsg(wait);
    setBusy(true);
    const r = await api.post<{ message: string; result: Record<string, unknown> }>('staff', '/staff/desk/act', body);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    success(); setMsg({ ok: true, text: r.data.message || a.done }); setV(init()); onDone?.(r.data.result ?? {});
  };
  const press = () => { if (missing.length) return setMsg({ ok: false, text: `Still needed: ${missing.join(', ')}.` }); if (a.confirm) setAsk(true); else run(); };
  const body = (
    <View style={{ gap: space.s }}>
      {a.fields.map((f) => {
        if (f.kind === 'bool') return <View key={f.k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}><Switch style={{ alignSelf: 'center' }} accessibilityLabel={f.label} value={!!v[f.k]} onValueChange={(x) => setV((o) => ({ ...o, [f.k]: x }))} /><Text style={{ color: c.text, flex: 1, fontSize: type.body }}>{f.label}</Text></View>;
        if (f.kind === 'pick' && f.options) return <Pick key={f.k} label={f.label} value={String(v[f.k] ?? '')} options={f.options} onChange={(x) => setV((o) => ({ ...o, [f.k]: x }))} />;
        if (f.kind === 'date' || f.kind === 'datetime') { const same = { label: f.label, value: String(v[f.k] ?? ''), set: (x: string) => setV((o) => ({ ...o, [f.k]: x })) }; return f.kind === 'date' ? <DateField key={f.k} {...same} required={f.required} /> : <DayTime key={f.k} {...same} />; }
        const long = f.kind === 'long';
        return <Field key={f.k} label={f.label} value={String(v[f.k] ?? '')} onChangeText={(x) => setV((o) => ({ ...o, [f.k]: x }))} multiline={long} numberOfLines={long ? 3 : 1} maxLength={f.max}
          keyboardType={f.kind === 'cents' ? moneyKeys(f.label) : f.kind === 'int' ? 'number-pad' : 'default'} autoCapitalize={f.kind === 'text' && /email|model|storage|imei|serial|tracking/i.test(f.k + f.label) ? 'none' : 'sentences'}
          placeholder={f.hint} />;
      })}
      <Button title={a.label} kind={a.variant === 'primary' ? 'primary' : a.variant === 'danger' ? 'danger' : 'quiet'} busy={busy} onPress={press} />
      {msg?.ok ? <Done tap={false}>{msg.text}</Done> : msg ? <Note kind="bad">{msg.text}</Note> : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title={a.label}><P>{a.confirm}</P><Button title={a.label} kind={a.variant === 'danger' ? 'danger' : 'primary'} onPress={run} /></Sheet>
    </View>
  );
  if (quiet || a.fields.length === 0) return body;
  return <Card>{body}</Card>;
}

type ListProps<T> = { data: T[]; render: (r: T, i: number) => ReactNode; empty: { title: string; body?: string }; header?: ReactNode; reload: () => Promise<unknown> | void; search?: (r: T, q: string) => boolean; searchLabel?: string; actions?: Array<{ id: string; label: string }>; onAction?: (id: string) => void; keyOf: (r: T) => string };
/** A list with the kit's pull-down actions: search, refresh and the screen's own actions (new, filter). */
export function Pulled<T>({ data, render, empty, header, reload, search, searchLabel = 'Search', actions = [], onAction, keyOf }: ListProps<T>) {
  const [q, setQ] = useState(''); const { c } = useTheme();
  const rows = search && q.trim() ? data.filter((r) => search(r, q)) : data;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<T> data={rows} keyExtractor={keyOf} renderItem={({ item, index }) => <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}><Reveal i={index}>{render(item, index)}</Reveal></View>}
        actions={actions} onAction={(id) => onAction?.(id)} onRefresh={reload}
        header={<View style={{ padding: space.l, gap: space.m }}>{header}{search && (data.length > 5 || q) ? <ListSearch label={searchLabel} value={q} onChange={setQ} /> : null}</View>}
        ListEmptyComponent={<View style={{ paddingHorizontal: space.l }}><Empty title={q ? 'Nothing matches' : empty.title} body={q ? 'Try other words.' : empty.body} /></View>} />
    </View>
  );
}
export { Chips, Row, radius, Details as Kv };
