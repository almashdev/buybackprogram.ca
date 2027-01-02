import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, StackActions, createNavigationContainerRef, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { Frame } from '@almash/kit/native-app/Layout';
import { BarFrame } from '@almash/kit/native-app/bar';
import { SavedLine, useSavedReload } from '@almash/kit/native-app/saved-files';
import { Aside, Bar, Beside } from './bar';
import { EndPad, Empty, H2, Icon, P, Pressy, Screen, useTheme } from './ui';
import { HIT, space, type } from './theme';
import { BAR, panes, sideTabs } from './layout';
import { useMe } from './auth';
import parity from '../parity.json';
import { askRow } from '@almash/kit/native-app/row-first';
import { SCREENS } from './screens';
import { PdfViewer } from './PdfViewer';
import { LOCAL, isExternal, isIntent, resolve, type ParityMap } from './routes';
import { PhotoTray } from './PhotoTray';
import { listOf, tabFor, type Portal } from './portals/menu';

// In-app navigation by site path: every link in the app is a site path, and parity.json says which native screen shows it. Pages open on
// the phone's own navigation stack (the kit's bar with a way back, swipe back, and the page underneath kept as it was).
const MAP: ParityMap = { ...(parity as ParityMap), ...LOCAL };
type Pages = { home: { screen?: string; params?: { hash: string; n: number } } | undefined; page: { path: string }; pdf: { url: string; title: string } };
const ref = createNavigationContainerRef<Pages>();
const Stack = createNativeStackNavigator<Pages>();

type Nav = { open: (to: string) => void; openPdf: (url: string, title?: string) => void; back: () => void; portal: Portal | undefined; setPortal: (p: Portal) => void };
const N = createContext<Nav>({ open: () => {}, openPdf: () => {}, back: () => {}, portal: undefined, setPortal: () => {} });
export const useNav = () => useContext(N);

/** Runs `fn` when the page comes back to the front (after a page above it closed, or the tab was chosen again), not on the first show. */
export function useReturn(fn: () => void) {
  const on = useIsFocused(); const was = useRef(true); const f = useRef(fn); f.current = fn;
  useSavedReload(on, () => f.current()); // and when the signal is back
  useEffect(() => { if (on && !was.current) f.current(); was.current = on; }, [on]);
}
export { useIsFocused };

/** A site path drawn as its native screen. Used for tabs and for pushed pages. `hash` scrolls to that part of the page. */
export function Route({ path, hash, n }: { path: string; hash?: string; n?: number }) {
  askRow(path);   // an alert's ?on=<id>: the lists of this page begin with that row
  const r = resolve(MAP, path);
  const C = r ? SCREENS[r.screen] : undefined;
  if (!r || !C) return <Screen><H2>This page is not in the app yet</H2><P quiet>Go back, or open More to find it.</P></Screen>;
  return <C key={path} path={r.path} params={r.params} query={r.query} hash={hash ?? r.hash} n={n} />;
}

type BarOf = Omit<Parameters<typeof BarFrame>[0], 'children'>;
const Dock = createContext<(on: boolean) => void>(() => {});
/** For a page whose field stands fixed at the bottom (the live chat): on an iPhone the page ends above the keyboard. Every page that scrolls makes that room in
 *  its own list, and would have it twice. */
export function useDocked() { const set = useContext(Dock); useEffect(() => { set(true); return () => set(false); }, [set]); }
/** A screen: its bar at the top, then the page, clear of both side insets. `side`: the tabs stand left of it and keep the left inset themselves. Each pane caps its own width (Frame). */
function PageFrame({ children, end = 0, side, bar }: { children: ReactNode; end?: number; side?: boolean; bar: BarOf }) {
  const { c } = useTheme(); const i = useSafeAreaInsets(); const [docked, setDocked] = useState(false);
  return (
    <Dock.Provider value={setDocked}><EndPad.Provider value={end}>
      <KeyboardAvoidingView enabled={docked} behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flex: 1, marginLeft: side ? 0 : i.left, marginRight: i.right }}><BarFrame {...bar}><SavedLine /><View style={{ flex: 1, flexDirection: 'row' }}>{children}</View></BarFrame></View>
      </KeyboardAvoidingView>
    </EndPad.Provider></Dock.Provider>
  );
}
/** Always a width, never `flex` in one window and not in the other: on iOS a part that changes between the two keeps its old width when the phone folds.
 *  The first of two panes: a list. A link in it that is one of its own rows opens beside it; any other link opens as everywhere. */
function ListPane({ width, hidden, pick, children }: { width: number; hidden?: boolean; pick: (to: string) => boolean; children: ReactNode }) {
  const { c } = useTheme(); const nav = useNav();
  const own = useMemo(() => ({ ...nav, open: (to: string) => { if (!pick(to)) nav.open(to); } }), [nav, pick]);
  return <View style={[{ backgroundColor: c.bg, borderColor: c.line }, { width: width || '100%', borderRightWidth: width ? StyleSheet.hairlineWidth : 0 }, hidden ? { display: 'none' } : null]}><N.Provider value={own}><Frame>{children}</Frame></N.Provider></View>;
}

/** The body of a tab. In a wide window a tab that is a list or a menu (`master`) shows the page of a row beside it. The page stays the same one when
 *  the window folds: it then covers the list, with a way back, and what was typed in it is kept. In a narrow window a row opens on the stack. */
export function TabFrame({ master, bar, children }: { master: boolean; bar: BarOf; children: ReactNode }) {
  const { width, height } = useWindowDimensions(); const i = useSafeAreaInsets(); const { c } = useTheme(); const nav = useNav(); const front = useIsFocused();
  const side = sideTabs(width, height), p = panes(width, i, side ? BAR : 0), split = master && p.split;
  const [at, setAt] = useState<string | null>(null); const alone = at !== null && !split;
  const close = useCallback(() => setAt(null), []);
  const pick = useCallback((to: string) => { if (!split || isIntent(to) || isExternal(to) || tabFor(nav.portal, to)) return false; setAt(to); return true; }, [split, nav.portal]);
  useEffect(() => { if (!alone || !front) return; const s = BackHandler.addEventListener('hardwareBackPress', () => { setAt(null); return true; }); return () => s.remove(); }, [alone, front]);
  const inPane = useMemo(() => ({ ...nav, back: close }), [nav, close]);
  return (
    <PageFrame side={side} bar={bar}>
      <ListPane key="list" width={split ? p.list : 0} hidden={alone} pick={pick}><Aside on={split || alone} tab={bar.title}>{children}</Aside></ListPane>
      {at !== null || split ? <View key="page" style={{ flex: 1 }}>
        {alone ? <View style={{ paddingHorizontal: space.s }}><Pressy label="Go back" onPress={close}><View style={{ flexDirection: 'row', alignItems: 'center', minHeight: HIT, gap: space.xs }}><Icon name="back" color={c.ink} /><Text style={{ color: c.ink, fontSize: type.body }}>Back</Text></View></Pressy></View> : null}
        <N.Provider value={inPane}><Frame>{at !== null ? <Aside on><ScreenGuard key={at}><Route path={at} /></ScreenGuard></Aside> : <View style={{ flex: 1, justifyContent: 'center' }}><Empty title="Nothing open" body="Choose a row on the left. It opens here." /></View>}</Frame></N.Provider>
      </View> : null}
    </PageFrame>
  );
}

/** A page on the stack. In a wide window a page that belongs to a list stands beside that list, and a row there changes the page. What stands round the
 *  page is the same in both windows: a wrapper that changed would build the page again and lose what was typed in it. */
function Page({ route, navigation }: { route: { params: { path: string } }; navigation: { setParams: (p: { path: string }) => void } }) {
  const i = useSafeAreaInsets(); const { width } = useWindowDimensions(); const { roles } = useMe(); const path = route.params.path;
  const p = panes(width, i, 0), list = listOf(path, roles), split = p.split && list !== null;
  const pick = useCallback((to: string) => { if (listOf(to, roles) !== list) return false; navigation.setParams({ path: to }); return true; }, [list, roles, navigation]);
  return (
    <PageFrame end={Math.max(i.bottom, 1)} bar={{ at: { path } }}>
      {split ? <ListPane key="list" width={p.list} pick={pick}><Beside><ScreenGuard key={list}><Route path={list} /></ScreenGuard></Beside></ListPane> : null}
      <View key="page" style={{ flex: 1 }}><Frame><ScreenGuard key={path}><Route path={path} /></ScreenGuard></Frame></View>
    </PageFrame>
  );
}
function PdfPage({ route }: { route: { params: { url: string; title: string } } }) { const i = useSafeAreaInsets(); return <View style={{ flex: 1, paddingBottom: i.bottom, paddingLeft: i.left, paddingRight: i.right }}><BarFrame at={{ path: '/app/pdf' }} title={route.params.title}><ScreenGuard key={route.params.url}><PdfViewer url={route.params.url} /></ScreenGuard></BarFrame></View>; }

const canGoBack = () => ref.isReady() && ref.canGoBack();
export function NavProvider({ home }: { home: () => ReactNode }) {
  const { c, dark } = useTheme();
  const [portal, setPortal] = useState<Portal | undefined>(undefined); const at = useRef(portal); at.current = portal; const n = useRef(0);
  const waiting = useRef<string | null>(null);
  const open = useCallback((to: string) => {
    if (isIntent(to)) { Linking.openURL(to).catch(() => {}); return; }
    // a page kept for no signal holds no private link (src/kept.ts)
    if (/\/null(?=[/?#]|$)/.test(to)) { Alert.alert('This page needs a signal', 'It opens as soon as the phone reaches us again.'); return; }
    if (isExternal(to)) return; // no web pages: a web address never opens inside or outside the app
    if (!ref.isReady()) { waiting.current = to; return; }
    const tab = tabFor(at.current, to);
    if (tab) ref.dispatch(StackActions.popTo('home', { screen: tab.id, params: { hash: to.split('#')[1] ?? '', n: ++n.current } }));
    else ref.dispatch(StackActions.push('page', { path: to }));
  }, []);
  const openPdf = useCallback((url: string, title = 'Document') => { if (/^https:\/\//.test(url) || __DEV__) ref.dispatch(StackActions.push('pdf', { url, title })); else Linking.openURL(url).catch(() => {}); }, []);
  const back = useCallback(() => { if (ref.isReady() && ref.canGoBack()) ref.goBack(); }, []);
  const nav = useMemo(() => ({ open, openPdf, back, portal, setPortal }), [open, openPdf, back, portal]);
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } };
  const Home = useCallback(() => <>{home()}</>, [home]);
  return (
    <N.Provider value={nav}>
      <NavigationContainer ref={ref} theme={theme} onReady={() => { const w = waiting.current; waiting.current = null; if (w) open(w); }}>
        <Bar open={open} back={back} canGoBack={canGoBack}>
          {/* every screen has the kit's bar (src/bar.tsx), so the stack draws none; swipe back stays the phone's own */}
          <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Screen name="home" component={Home} />
            <Stack.Screen name="page" component={Page} />
            <Stack.Screen name="pdf" component={PdfPage} />
          </Stack.Navigator>
        </Bar>
        <PhotoTray open={open} />
      </NavigationContainer>
    </N.Provider>
  );
}
