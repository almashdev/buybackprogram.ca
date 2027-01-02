import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Linking, Platform, View, useWindowDimensions } from 'react-native';
import { BarProvider, useBarAct, useBarSearch, useBarTitle, type BarConfig, type BarItem } from '@almash/kit/native-app/bar';
import { tabTitle, type BarAt } from '@almash/kit/native-app/bar-map';
import { pageTitle } from '@almash/kit/native-app/layout';
import { H1 as KitH1 } from '@almash/kit/native-app/ui';
// the kit's own parts of a page under its bar: the same modules the bar itself uses
import { BarTop, HeadCtx, setHead, type Head } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { useSavedAt } from '@almash/kit/native-app/saved-files';
import { besideTop } from './layout';
import { api } from './session';
import { useMe } from './auth';
import { BAR_MAP } from './bar-map';
import { isStaff } from './portals/menu';

// The bar at the top of every screen (kit native-app/bar, REQ-112): the system's own on an iPhone, drawn on Android. bar-map.ts says
// which buttons a screen has; this file says what they do, and how a page of ours tells the bar its title and its search.
export type Counts = Partial<Record<'leads' | 'inbox' | 'bench' | 'payouts' | 'ids' | 'alerts' | 'todos', number>>;
let counts: Counts = {}; const seen = new Set<() => void>();
/** The numbers on the tabs and on the bell. Read in the frame (Shell), shown by the bar of every page. */
export const setCounts = (n: Counts): void => { counts = n; seen.forEach((f) => f()); };
export const useCounted = (): Counts => useSyncExternalStore((f) => { seen.add(f); return () => { seen.delete(f); }; }, () => counts, () => counts);

/** Turns the bar on. `open`, `back` and `canGoBack` are the app's own navigation. */
export function Bar({ open, back, canGoBack, children }: { open: (to: string) => void; back: () => void; canGoBack: () => boolean; children: ReactNode }) {
  const { roles } = useMe(); const n = useCounted(); const staff = isStaff(roles), seller = roles.includes('seller');
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => { api.meta().then((m) => { if (m.ok) setPhone(m.data.phone); }).catch(() => {}); }, []);
  const buttons = useCallback((at: BarAt): Record<string, BarItem | null> => {
    const where = 'tab' in at ? '' : at.path, desk = 'tab' in at ? !/^(public|investor):/.test(at.tab) : /^\/(staff|admin)(\/|$)/.test(where);
    const go = (to: string) => () => open(to);
    if (desk) return !staff ? { call: null } : { call: null,
      todo: { label: 'To do', icon: 'tasks', sf: 'checklist', onPress: go('/staff/todos') },
      alerts: { label: 'Alerts', badge: n.alerts || undefined, onPress: go('/staff/alerts') },
      search: { label: 'Find anything', icon: 'search', sf: 'magnifyingglass', onPress: go('/staff/search') },
      help: { label: 'Guide', onPress: go('/staff/guide') },
      bug: { label: 'Report a bug', icon: 'pencil', sf: 'ladybug', onPress: go(`/app/report-bug${where ? `?page=${encodeURIComponent(where.split('?')[0]!)}` : ''}`) } };
    return { search: { label: 'Search', onPress: go('/search') }, alerts: seller ? { label: 'Updates', onPress: go('/account/updates') } : null, chat: { label: 'Chat with us', icon: 'chat', sf: 'message', onPress: go('/app/chat') } };
  }, [open, staff, seller, n.alerts]);
  const bar = useMemo<BarConfig>(() => ({ map: BAR_MAP, buttons, phone, back, canGoBack }), [buttons, phone, back, canGoBack]);
  return <BarProvider bar={bar}>{children}</BarProvider>;
}

/** A page that stands beside another one, or under a switch of its own, does not speak for the bar: it shows its own title and search. */
const Over = createContext<{ name: string; h: Head } | null>(null);
/** `tab`: the name of the tab whose list stands beside a page. The name is said in large letters once: by the phone's own bar, or by the list. */
export function Aside({ on, tab, children }: { on: boolean; tab?: string; children: ReactNode }) {
  const h = useContext(HeadCtx);
  return <Over.Provider value={useMemo(() => (on && tab && h ? { name: tab, h } : null), [on, tab, h])}><HeadCtx.Provider value={on ? null : h}>{children}</HeadCtx.Provider></Over.Provider>;
}

/** The list beside an opened page. The page speaks for the bar in every window, so what somebody types in it stays when the phone folds or opens;
 *  on an iPhone that page runs on under the system's bar, and the list beside it then starts below the bar itself. */
export function Beside({ children }: { children: ReactNode }) {
  const h = useContext(HeadCtx), top = useContext(BarTop), line = useSavedAt() !== null;
  const under = useSyncExternalStore((f) => { h?.subs.add(f); return () => { h?.subs.delete(f); }; }, () => !!h?.under, () => !!h?.under);
  return <View style={{ flex: 1, paddingTop: besideTop(under, line, top) }}><Aside on>{children}</Aside></View>;
}

const first = new WeakMap<Head, string>();
/** A page's title. The first one names the page in the bar too; on a tab a short one is the large title, and is not said twice. */
export function H1({ children }: { children: string }) { const h = useContext(HeadCtx), over = useContext(Over); return h ? <BarH1 h={h}>{children}</BarH1> : over?.name.toLowerCase() === children.trim().toLowerCase() ? <PaneH1 h={over!.h}>{children}</PaneH1> : <KitH1>{children}</KitH1>; }
function PaneH1({ h, children }: { h: Head; children: string }) {
  const system = Platform.OS === 'ios' && !pageTitle(useWindowDimensions());
  useLayoutEffect(() => { if (system) return; setHead(h, { big: true }); return () => setHead(h, { big: false }); }, [h, system]);
  return system ? null : <KitH1>{children}</KitH1>;
}
function BarH1({ h, children }: { h: Head; children: string }) {
  const id = useId(); const [, again] = useReducer((x: number) => x + 1, 0);
  if (!first.has(h)) first.set(h, id);
  const mine = first.get(h) === id, t = h.tab ? tabTitle(h.label, children) : { title: children, said: false };
  // the title before this one has gone: this one takes its place
  useLayoutEffect(() => { if (!first.has(h)) { first.set(h, id); again(); } return () => { if (first.get(h) === id) first.delete(h); }; }, [h, id]);
  useBarTitle(mine ? t.title : null, !t.said);
  return mine && t.said ? null : <KitH1>{children}</KitH1>;
}
/** The name of an opened page that draws its title in a part of its own (a hero). A tab keeps its own name. */
export function PageName({ title }: { title: string }) { const h = useContext(HeadCtx); useBarTitle(h && !h.tab ? title : null, true); return null; }

/** The search of a page's list, in the bar. `plain` is what a page without a bar of its own shows instead. */
export function BarSearch({ label, value, onChange, onSubmit, plain }: { label: string; value: string; onChange: (v: string) => void; onSubmit?: () => void; plain: ReactNode }) {
  const h = useContext(HeadCtx);
  useBarSearch(h ? { placeholder: label, value, onChange, onSubmit } : null);
  return h ? null : <>{plain}</>;
}

/** The person this page is about, over the same line as ours. Without a line (or a number they may see) there is no button. */
export function CallThem({ phone }: { phone: string | null }) {
  useBarAct('callthem', phone ? { label: 'Call', onPress: () => { Linking.openURL(`tel:${phone.replace(/[^+\d]/g, '')}`).catch(() => {}); } } : null);
  return null;
}
