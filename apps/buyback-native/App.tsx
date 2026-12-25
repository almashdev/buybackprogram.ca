import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import { BRAND } from './src/theme';
import { ThemeProvider, Screen, H1, P, Button, Skeleton, useTheme } from './src/ui';
import { AuthProvider, useMe } from './src/auth';
import { NavProvider, useNav } from './src/nav';
import { Shell } from './src/Shell';
import { api, biometricOn, hasKey, hasSeller, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { glance } from './src/glance';
import { QUICK } from './src/quick';
import { createOpener, whenInFront } from './src/opener';
import { appPath, isSignInReturn } from './src/links';
import { isStaff } from './src/portals/menu';
import { shouldLock } from './src/who';

const STORE = { ios: 'itms-apps://apps.apple.com/search?term=BuyBack%20Program', android: 'market://details?id=ca.buybackprogram.app' };

// What opens a page from outside the app: a link in an email, a widget or the card (all three are links), a tapped alert, the icon's menu.
// The listeners are there from the first moment and the page waits in `opener` until the app is ready and unlocked.
const opener = createOpener();
const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };
const take = (url: string | null) => { const p = url ? appPath(url) : null; if (p && p !== '/') opener.take(p); };
let began = false;
/** The frame of the signed-in or signed-out app. */
function Home() {
  const { roles } = useMe(); const { open } = useNav(); const staff = isStaff(roles), seller = roles.includes('seller');
  useEffect(() => opener.attach(open), [open]);
  useGlance(glance, roles.join());
  useQuickActions(QuickActions, QUICK, roles, opener.take);
  useEffect(() => { if (staff) refreshAlerts().catch(() => {}); else if (seller) refreshAlerts('seller').catch(() => {}); }, [staff, seller]);
  return <Shell />;
}
const drawHome = () => <Home />;
function Ready() { return useMe().ready ? <NavProvider home={drawHome} /> : <Plain><Skeleton lines={4} /></Plain>; }

/** A page outside the frame (loading, locked, update): clear of the notch by itself. */
function Plain({ children }: { children: React.ReactNode }) { const i = useSafeAreaInsets(); const { c } = useTheme(); return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: i.top, paddingLeft: i.left, paddingRight: i.right }}><Screen>{children}</Screen></View>; }

function Root() {
  const [state, setState] = useState<'loading' | 'ok' | 'locked' | 'update'>('loading'); const away = useRef<number | null>(null);
  const locks = async () => (await biometricOn()) && ((await hasKey()) || (await hasSeller()));
  const check = useCallback(async () => { setState((await locks()) && !(await unlock()) ? 'locked' : 'ok'); }, []);
  useAlertTaps(Notifications, taps, take);
  useEffect(() => {
    // the link that started the app opens once; the return of a sign-in opens the account
    if (!began) { began = true; Linking.getInitialURL().then((u) => { if (isSignInReturn(u)) opener.take('/account'); else take(u); }).catch(() => {}); }
    const sub = Linking.addEventListener('url', (e) => take(e.url));
    return () => sub.remove();
  }, []);
  useEffect(() => { api.meta().then((m) => { if (!m.ok && m.code === 'update_app') setState('update'); }); return whenInFront(AppState, () => { void check(); }); }, [check]);
  useEffect(() => {
    const s = AppState.addEventListener('change', async (a) => {
      if (a === 'background') { away.current ??= Date.now(); return; }
      if (a !== 'active') return;
      const since = away.current; away.current = null;
      if (shouldLock(since, Date.now()) && (await locks())) { opener.locking(); setState((x) => (x === 'ok' ? 'locked' : x)); if (await unlock()) setState((x) => (x === 'locked' ? 'ok' : x)); }
    });
    return () => s.remove();
  }, []);
  if (state === 'loading') return <Plain><Skeleton lines={4} /></Plain>;
  if (state === 'update') return <Plain><H1>Update BuyBack</H1><P quiet>This version is too old to use safely. The new one takes a minute.</P><Button title="Open the store" onPress={() => { Linking.openURL(STORE[process.env.EXPO_OS === 'android' ? 'android' : 'ios']).catch(() => {}); }} /></Plain>;
  if (state === 'locked') return <Plain><H1>BuyBack is locked</H1><P quiet>Unlock with Face ID, your fingerprint or your passcode.</P><Button title="Unlock" onPress={check} /></Plain>;
  return <AuthProvider><Ready /></AuthProvider>;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={BRAND}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
