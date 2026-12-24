import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Switch, Text, View } from 'react-native';
import type { ApiCode } from '@almash/kit/native-app/api-core';
import { api } from '../../../session';
import { useIsFocused, useNav, useReturn } from '../../../nav';
import { Badge, Button, Card, Empty, Field, H2, Note, P, PullActionsList, Pressy, Reveal, Row, Screen, Sheet, Skeleton, success, useTheme } from '../../../ui';
import { HIT, radius, space, type } from '../../../theme';

// Shared pieces of the Sales desk screens: one loader with polling, the load states, action forms, tiles and filters.
export type Opt = { value: string; label: string };
export type FieldDef = { k: string; label: string; kind: 'text' | 'long' | 'cents' | 'int' | 'bool' | 'pick' | 'date' | 'datetime'; max?: number; required?: boolean; options?: Opt[]; init?: string | boolean; hint?: string };
export type ActionDef = { name: string; label: string; hidden: Record<string, string>; fields: FieldDef[]; done: string; confirm?: string; variant?: 'primary' | 'ghost' | 'danger'; values: Record<string, string> };

/** Load a staff endpoint. `poll` (ms) refreshes it while the app is in front: chats and the unanswered list use it for live updates. */
export function useLoad<T>(path: string, poll = 0) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [code, setCode] = useState<ApiCode | null>(null); const [busy, setBusy] = useState(true);
  const on = useRef(true); const front = useIsFocused();
  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setBusy(true);
    const r = await api.get<T>('staff', path);
    if (!on.current) return;
    setBusy(false);
    if (r.ok) { setData(r.data); setErr(null); setCode(null); } else if (!quiet || !data) { setErr(r.error); setCode(r.code); }
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { on.current = true; setData(null); setErr(null); Promise.resolve().then(() => reload()); return () => { on.current = false; }; }, [reload]);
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

/** The four states of every screen: loading, error (with "no connection" in plain words), the content. Empty is the content's job. */
export function Load<T>({ s, children }: { s: ReturnType<typeof useLoad<T>>; children: (d: T) => ReactNode }) {
  if (s.data) return <>{children(s.data)}</>;
  if (s.err) return <Screen><H2>{s.code === 'offline' ? 'You are offline' : 'This did not load'}</H2><Note kind="bad">{s.err}</Note><Button title="Try again" onPress={s.reload} /></Screen>;
  return <Screen><Skeleton lines={5} /></Screen>;
}

export function Chips({ items, value, onPick }: { items: Array<{ id: string; label: string; n?: number }>; value: string; onPick: (id: string) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((i) => (
        <Pressy key={i.id} role="tab" label={i.label} onPress={() => onPick(i.id)}>
          <View style={{ minHeight: 36, paddingHorizontal: space.m, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: i.id === value ? c.ink : c.line, backgroundColor: i.id === value ? c.ink : 'transparent' }}>
            <Text style={{ color: i.id === value ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{i.label}{i.n !== undefined ? ` ${i.n}` : ''}</Text>
          </View>
        </Pressy>
      ))}
    </View>
  );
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

export function Kv({ rows }: { rows: Array<[string, string | null | undefined | false]> }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s }}>
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([k, v]) => (
        <View key={k}><Text style={{ color: c.text2, fontSize: type.small }}>{k}</Text><Text selectable style={{ color: c.text, fontSize: type.body }}>{v as string}</Text></View>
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
export function ActionForm({ a, onDone, values, quiet }: { a: ActionDef; onDone?: (r: Record<string, unknown>) => void; values?: Record<string, string>; quiet?: boolean }) {
  const init = () => Object.fromEntries(a.fields.map((f) => [f.k, f.kind === 'bool' ? !!f.init : String(f.init ?? '')]));
  const [v, setV] = useState<Record<string, string | boolean>>(init); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [ask, setAsk] = useState(false);
  const { c } = useTheme();
  const missing = a.fields.filter((f) => f.required && f.kind !== 'bool' && String(v[f.k] ?? '').trim() === '').map((f) => f.label);
  const run = async () => {
    setAsk(false); setBusy(true);
    const r = await api.post<{ message: string; result: Record<string, unknown> }>('staff', '/staff/desk/act', { name: a.name, hidden: { ...a.values, ...(values ?? {}) }, values: v });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    success(); setMsg({ ok: true, text: r.data.message || a.done }); setV(init()); onDone?.(r.data.result ?? {});
  };
  const press = () => { if (missing.length) return setMsg({ ok: false, text: `Still needed: ${missing.join(', ')}.` }); if (a.confirm) setAsk(true); else run(); };
  const body = (
    <View style={{ gap: space.s }}>
      {a.fields.map((f) => {
        if (f.kind === 'bool') return <View key={f.k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}><Switch accessibilityLabel={f.label} value={!!v[f.k]} onValueChange={(x) => setV((o) => ({ ...o, [f.k]: x }))} /><Text style={{ color: c.text, flex: 1, fontSize: type.body }}>{f.label}</Text></View>;
        if (f.kind === 'pick' && f.options) return <View key={f.k} style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text><Chips items={f.options.map((o) => ({ id: o.value, label: o.label }))} value={String(v[f.k] ?? '')} onPick={(x) => setV((o) => ({ ...o, [f.k]: x }))} /></View>;
        const long = f.kind === 'long';
        return <Field key={f.k} label={f.label} value={String(v[f.k] ?? '')} onChangeText={(x) => setV((o) => ({ ...o, [f.k]: x }))} multiline={long} numberOfLines={long ? 3 : 1} maxLength={f.max}
          keyboardType={f.kind === 'cents' ? 'decimal-pad' : f.kind === 'int' ? 'number-pad' : 'default'} autoCapitalize={f.kind === 'text' && /email|model|storage|imei|serial|tracking/i.test(f.k + f.label) ? 'none' : 'sentences'}
          placeholder={f.kind === 'date' ? 'YYYY-MM-DD' : f.kind === 'datetime' ? 'YYYY-MM-DD HH:MM' : undefined} />;
      })}
      <Button title={a.label} kind={a.variant === 'primary' ? 'primary' : 'quiet'} busy={busy} onPress={press} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title={a.label}><P>{a.confirm}</P><Button title={a.label} kind={a.variant === 'danger' ? 'accent' : 'primary'} onPress={run} /></Sheet>
    </View>
  );
  if (quiet || a.fields.length === 0) return body;
  return <Card>{body}</Card>;
}

type ListProps<T> = { data: T[]; render: (r: T, i: number) => ReactNode; empty: { title: string; body?: string }; header?: ReactNode; reload: () => Promise<unknown> | void; search?: (r: T, q: string) => boolean; searchLabel?: string; actions?: Array<{ id: string; label: string }>; onAction?: (id: string) => void; keyOf: (r: T) => string };
/** A list with the kit's pull-down actions: search, refresh and the screen's own actions (new, filter). */
export function Pulled<T>({ data, render, empty, header, reload, search, searchLabel = 'Search', actions = [], onAction, keyOf }: ListProps<T>) {
  const [q, setQ] = useState(''); const [find, setFind] = useState(false); const { c } = useTheme();
  const rows = search && q.trim() ? data.filter((r) => search(r, q)) : data;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<T> data={rows} keyExtractor={keyOf} renderItem={({ item, index }) => <View style={{ paddingHorizontal: space.l }}><Reveal i={index}>{render(item, index)}</Reveal></View>}
        actions={actions} onAction={(id) => onAction?.(id)} onRefresh={reload} hasSearch={!!search} onSearch={() => setFind(true)}
        header={<View style={{ padding: space.l, gap: space.m }}>{header}{find || q ? <Field label={searchLabel} value={q} onChangeText={setQ} autoFocus={find && !q} autoCorrect={false} /> : null}</View>}
        ListEmptyComponent={<View style={{ paddingHorizontal: space.l }}><Empty title={q ? 'Nothing matches' : empty.title} body={q ? 'Try other words.' : empty.body} /></View>} />
    </View>
  );
}
export { Row, radius };
