import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { Answer } from '../../api';
import { useMe } from '../../auth';
import { clearSeller } from '../../session';
import { api } from '../../session';
import { Button, Card, Field, H2, Note, P, Pressy, Reveal, Sheet, Skeleton, Row, useTheme } from '../../ui';
import { HIT, space, type } from '../../theme';

/** Load one answer; keeps the last good data while a refresh runs. A signed-out answer clears the seller session. */
export function useLoad<T>(load: () => Promise<Answer<T>>, deps: unknown[]) {
  const [s, set] = useState<{ data: T | null; err: { error: string; code: string } | null; loading: boolean }>({ data: null, err: null, loading: true });
  const { refresh } = useMe(); const fn = useRef(load); fn.current = load;
  const run = useCallback(async () => {
    set((p) => ({ ...p, loading: true, err: null }));
    const r = await fn.current();
    if (r.ok) set({ data: r.data, err: null, loading: false });
    else { set((p) => ({ data: p.data, err: { error: r.error, code: r.code }, loading: false })); if (r.code === 'auth') { await clearSeller(); await refresh(); } }
    return r.ok;
  }, [refresh]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, deps);
  return { ...s, reload: run, set: (data: T) => set({ data, err: null, loading: false }) };
}

/** Loading (skeleton), error with offline words and a retry, then the content. */
export function Async<T>({ st, children }: { st: { data: T | null; err: { error: string; code: string } | null; loading: boolean; reload: () => Promise<unknown> }; children: (d: T) => ReactNode }) {
  if (st.data) return <>{children(st.data)}</>;
  if (st.err) return <View style={{ gap: space.m }}><Note kind="bad">{st.err.error}</Note>{st.err.code === 'offline' ? <P quiet>You can still see this page again when your signal is back.</P> : null}<Button kind="quiet" title="Try again" onPress={st.reload} /></View>;
  return <Skeleton lines={4} />;
}

/** A button that runs an action, shows "Working" in the button and the answer beside it. */
export function useDo() {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = useCallback(async <T,>(f: () => Promise<Answer<T>>, okText?: (d: T) => string): Promise<T | null> => {
    setBusy(true); setMsg(null);
    const r = await f(); setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: okText ? okText(r.data) : '' }); return r.data; }
    setMsg({ ok: false, text: r.error }); return null;
  }, []);
  return { busy, msg, run, clear: () => setMsg(null) };
}
export const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m && m.text ? <Note kind={m.ok ? 'ok' : 'bad'}>{m.text}</Note> : null);

/** A checkbox row. */
export function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressy onPress={() => set(!on)} label={typeof children === 'string' ? children : undefined}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', paddingVertical: space.xs }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Text style={{ color: c.onInk, fontWeight: '700' }}>x</Text> : null}</View>
        <Text style={{ flex: 1, color: c.text, fontSize: type.small + 1, lineHeight: 20 }}>{children}</Text>
      </View>
    </Pressy>
  );
}

/** A choice from a short list, in a sheet. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void }) {
  const { c } = useTheme(); const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      <Pressy onPress={() => setOpen(true)} label={`${label}: ${cur?.label ?? 'choose'}`}>
        <View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}><Text style={{ color: c.text, fontSize: type.input }}>{cur?.label ?? 'Choose'}</Text></View>
      </Pressy>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {options.map((o) => <Row key={o.value} title={o.label} trailing={o.value === value ? 'Chosen' : undefined} onPress={() => { onChange(o.value); setOpen(false); }} />)}
      </Sheet>
    </View>
  );
}

export const Section = ({ title, children, i = 0 }: { title?: string; children: ReactNode; i?: number }) => <Reveal i={i}><Card>{title ? <H2>{title}</H2> : null}{children}</Card></Reveal>;
export { Field };

/** The devices of a list, each with its own price (the site's device list on the request and the sale). */
export function PriceLines({ rows }: { rows: Array<{ name: string; detail: string; amount: string }> }) {
  const { c } = useTheme();
  return <View>{rows.map((r, i) => (
    <View key={i} accessible accessibilityLabel={`${r.name}, ${r.detail}: ${r.amount}`} style={{ flexDirection: 'row', gap: space.m, paddingVertical: space.s, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
      <View style={{ flex: 1 }}><Text style={{ color: c.text, fontWeight: '600' }}>{r.name}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{r.detail}</Text></View>
      <Text style={{ color: c.text, fontWeight: '600', textAlign: 'right', maxWidth: '50%' }}>{r.amount}</Text>
    </View>))}</View>;
}

/** The address of a stored photo of one sale: the site's file door, opened with the sale's private token (as the site's own pages do). */
export function useFileUrl(token: string): (id: string) => string | null {
  const [site, setSite] = useState<string | null>(null);
  useEffect(() => { api.meta().then((m) => { if (m.ok) setSite(m.data.site); }); }, []);
  return (id) => (site ? `${site}/files/${id}?t=${encodeURIComponent(token)}` : null);
}
