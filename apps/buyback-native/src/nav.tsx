import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, StackActions, createNavigationContainerRef, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { Frame } from '@almash/kit/native-app/Layout';
import { EndPad, H2, P, Screen, useTheme } from './ui';
import parity from '../parity.json';
import { SCREENS } from './screens';
import { PdfViewer } from './PdfViewer';
import { LOCAL, isExternal, isIntent, resolve, type ParityMap } from './routes';
import { tabFor, type Portal } from './portals/menu';

// In-app navigation by site path: every link in the app is a site path, and parity.json says which native screen shows it. Pages open on
// the phone's own navigation stack (native header, back button, swipe back, and the page underneath kept as it was).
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
  useEffect(() => { if (on && !was.current) f.current(); was.current = on; }, [on]);
}
export { useIsFocused };

/** A site path drawn as its native screen. Used for tabs and for pushed pages. `hash` scrolls to that part of the page. */
export function Route({ path, hash, n }: { path: string; hash?: string; n?: number }) {
  const r = resolve(MAP, path);
  const C = r ? SCREENS[r.screen] : undefined;
  if (!r || !C) return <Screen><H2>This page is not in the app yet</H2><P quiet>Go back, or open More to find it.</P></Screen>;
  return <C key={path} path={r.path} params={r.params} query={r.query} hash={hash ?? r.hash} n={n} />;
}

/** Keeps a page clear of a side notch, above the keyboard and no wider than reads well on a tablet. */
export function PageFrame({ children, end = 0 }: { children: ReactNode; end?: number }) {
  const { c } = useTheme(); const i = useSafeAreaInsets();
  return (
    <EndPad.Provider value={end}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={i.top + 44} style={{ flex: 1, backgroundColor: c.bg }}>
        <Frame style={{ marginLeft: end ? i.left : 0, marginRight: i.right }}>{children}</Frame>
      </KeyboardAvoidingView>
    </EndPad.Provider>
  );
}
function Page({ route }: { route: { params: { path: string } } }) { const i = useSafeAreaInsets(); return <PageFrame end={Math.max(i.bottom, 1)}><ScreenGuard key={route.params.path}><Route path={route.params.path} /></ScreenGuard></PageFrame>; }
function PdfPage({ route }: { route: { params: { url: string } } }) { const i = useSafeAreaInsets(); return <View style={{ flex: 1, paddingBottom: i.bottom }}><ScreenGuard key={route.params.url}><PdfViewer url={route.params.url} /></ScreenGuard></View>; }

export function NavProvider({ home }: { home: () => ReactNode }) {
  const { c, dark } = useTheme();
  const [portal, setPortal] = useState<Portal | undefined>(undefined); const at = useRef(portal); at.current = portal; const n = useRef(0);
  const waiting = useRef<string | null>(null);
  const open = useCallback((to: string) => {
    if (isIntent(to)) { Linking.openURL(to).catch(() => {}); return; }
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
        <Stack.Navigator screenOptions={{ headerTitle: '', headerBackButtonDisplayMode: 'minimal', headerTintColor: c.ink, headerShadowVisible: false, headerStyle: { backgroundColor: c.bg }, contentStyle: { backgroundColor: c.bg } }}>
          <Stack.Screen name="home" component={Home} options={{ headerShown: false }} />
          <Stack.Screen name="page" component={Page} />
          <Stack.Screen name="pdf" component={PdfPage} options={({ route }) => ({ headerTitle: route.params.title })} />
        </Stack.Navigator>
      </NavigationContainer>
    </N.Provider>
  );
}
