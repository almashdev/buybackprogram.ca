import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { PortalShell } from '@almash/kit/native-app/PortalShell';
import { BRAND } from './src/theme';
import { ThemeProvider, Screen, H1, Button, Skeleton } from './src/ui';
import { AuthProvider, useMe } from './src/auth';
import { NavProvider, useNav } from './src/nav';
import { PORTALS } from './src/portals';
import { api, biometricOn, hasKey, unlock } from './src/session';
import { refreshAlerts } from './src/push';

const SITE = 'https://buybackprogram.ca';
const HOSTS = [SITE, 'https://www.buybackprogram.ca', 'buyback://'];
/** A universal link or app link into the site ("https://buybackprogram.ca/test/<token>") as the site path to open. */
const sitePath = (url: string): string | null => { const h = HOSTS.find((x) => url.startsWith(x)); return h ? '/' + url.slice(h.length).replace(/^\/+/, '') : null; };
/** An investor sign-in link from an email ("/investor/in/<43 chars>") as the native sign-in screen with the link filled in. */
const investorLink = (p: string): string | null => { const m = /^\/investor\/in\/([\w-]{43})\/?(?:[?#].*)?$/.exec(p); return m ? `/investor/sign-in?link=${m[1]}` : null; };

function Shell() {
  const { roles, ready } = useMe();
  const { open } = useNav();
  useEffect(() => {
    const take = (url: string | null) => { const p = url ? sitePath(url) : null; if (p && p !== '/') open(investorLink(p) ?? p); };
    Linking.getInitialURL().then(take).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => take(e.url));
    return () => sub.remove();
  }, [open]);
  useEffect(() => { if (roles.some((r) => !['seller'].includes(r))) refreshAlerts().catch(() => {}); }, [roles]);
  if (!ready) return <Screen><Skeleton lines={4} /></Screen>;
  return <PortalShell portals={PORTALS} roles={roles} />;
}

function Root() {
  const [state, setState] = useState<'loading' | 'ok' | 'locked' | 'update'>('loading');
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if ((await hasKey()) && !(await unlock())) return setState('locked');
    setState('ok');
  }, []);
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  useEffect(() => {
    const s = AppState.addEventListener('change', async (a) => { if (a === 'active' && (await hasKey()) && (await biometricOn()) && !(await unlock())) setState('locked'); });
    return () => s.remove();
  }, []);
  if (state === 'loading') return <Screen><Skeleton lines={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update BuyBack</H1><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'locked') return <Screen><H1>BuyBack is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <AuthProvider><NavProvider><Shell /></NavProvider></AuthProvider>;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={BRAND}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
