import { Done } from '@almash/kit/native-app/Done';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { Answer } from '../../api';
import { useMe } from '../../auth';
import { useReturn } from '../../nav';
import { clearSeller } from '../../session';
import { api } from '../../session';
import { Card, Field, H2, Icon, Note, Pick, Pressy, Reveal, Skeleton, Trouble, useTheme } from '../../ui';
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
  useReturn(() => { void run(); });
  return { ...s, reload: run, set: (data: T) => set({ data, err: null, loading: false }) };
}

/** Loading (skeleton), error with offline words and a retry, then the content. */
export function Async<T>({ st, children }: { st: { data: T | null; err: { error: string; code: string } | null; loading: boolean; reload: () => Promise<unknown> }; children: (d: T) => ReactNode }) {
  if (st.data) return <>{children(st.data)}</>;
  if (st.err) return <View style={{ gap: space.m }}><Trouble text={st.err.error} code={st.err.code} retry={() => { void st.reload(); }} /></View>;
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
export const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m && m.text ? (m.ok ? <Done>{m.text}</Done> : <Note kind="bad">{m.text}</Note>) : null);

/** A checkbox row. */
export function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressy onPress={() => set(!on)} label={typeof children === 'string' ? children : undefined}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: HIT, paddingVertical: space.xs }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="tick" size={16} color={c.onInk} weight={3} /> : null}</View>
        <Text style={{ flex: 1, color: c.text, fontSize: type.small + 1, lineHeight: 20 }}>{children}</Text>
      </View>
    </Pressy>
  );
}

export const Section = ({ title, children, i = 0 }: { title?: string; children: ReactNode; i?: number }) => <Reveal i={i}><Card>{title ? <H2>{title}</H2> : null}{children}</Card></Reveal>;
export { Field, Pick };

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
  return (id) => (site && token ? `${site}/files/${id}?t=${encodeURIComponent(token)}` : null);
}
