import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { testToken, type Meta } from './src/api';
import { ThemeProvider, useTheme, Screen, H1, Button, Skeleton } from './src/ui';
import { api, clearAll, hasKey, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { Quote } from './src/screens/Quote';
import { Test } from './src/screens/Test';
import { Connect } from './src/screens/Connect';
import { Board } from './src/screens/Board';
import { Sale } from './src/screens/Sale';
import { Checklist } from './src/screens/Checklist';
import { Settings } from './src/screens/Settings';

const SITE = 'https://buybackprogram.ca';
type SellerTabs = { Price: undefined; Test: undefined; Settings: undefined };
type StaffTabs = { Intake: undefined; Settings: undefined };
type Stack = { SellerTabs: NavigatorScreenParams<SellerTabs> | undefined; StaffTabs: NavigatorScreenParams<StaffTabs> | undefined; Sale: { id: string }; Checklist: { device: string } };
const S = createNativeStackNavigator<Stack>();
const ST = createBottomTabNavigator<SellerTabs>();
const FT = createBottomTabNavigator<StaffTabs>();
const linking: LinkingOptions<Stack> = { prefixes: [SITE, 'buyback://', Linking.createURL('/')], config: { screens: { SellerTabs: { screens: { Price: 'sell', Test: 'test' } } } } };

function Main({ staff, meta, testLink, connect, disconnect }: { staff: boolean; meta: Meta | null; testLink: string | null; connect: () => void; disconnect: () => Promise<void> }) {
  const { c } = useTheme();
  const dark = c.bg === '#0A121E';
  const base = dark ? DarkTheme : DefaultTheme;
  const tabs = { tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } };
  return (
    <NavigationContainer linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator>
        {staff ? (
          <S.Screen name="StaffTabs" options={{ headerShown: false }}>{({ navigation }) => (
            <FT.Navigator screenOptions={tabs}>
              <FT.Screen name="Intake" options={{ title: 'Intake' }}>{() => <Board openSale={(id) => navigation.navigate('Sale', { id })} />}</FT.Screen>
              <FT.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings meta={meta} staff disconnect={disconnect} />}</FT.Screen>
            </FT.Navigator>
          )}</S.Screen>
        ) : (
          <S.Screen name="SellerTabs" options={{ headerShown: false }}>{() => (
            <ST.Navigator screenOptions={tabs}>
              <ST.Screen name="Price" options={{ title: 'Get a price' }}>{() => <Quote meta={meta} openSite={(u) => Linking.openURL(u)} />}</ST.Screen>
              <ST.Screen name="Test" options={{ title: 'Test my phone' }}>{() => <Test initial={testLink} />}</ST.Screen>
              <ST.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings meta={meta} staff={false} disconnect={disconnect} connect={connect} />}</ST.Screen>
            </ST.Navigator>
          )}</S.Screen>
        )}
        <S.Screen name="Sale" options={{ title: 'Sale' }}>{({ route, navigation }) => <Sale id={route.params.id} openTest={(device) => navigation.navigate('Checklist', { device })} />}</S.Screen>
        <S.Screen name="Checklist" options={{ title: 'Checklist' }}>{({ route, navigation }) => <Checklist device={route.params.device} finished={() => navigation.goBack()} />}</S.Screen>
      </S.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'seller' | 'connect' | 'locked' | 'staff' | 'update'>('loading');
  const [meta, setMeta] = useState<Meta | null>(null); const [testLink, setTestLink] = useState<string | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (m.ok) setMeta(m.data);
    if (!(await hasKey())) return setState('seller');
    if (!(await unlock())) return setState('locked');
    const probe = await api.board();
    if (!probe.ok && probe.code === 'auth') { await clearAll(); return setState('seller'); }
    setState('staff'); refreshAlerts().catch(() => {});
  }, []);
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  // the self-test link from the sale page opens the app on the test (a universal link or app link)
  useEffect(() => {
    const take = (url: string | null) => { const t = url ? testToken(url) : null; if (t) setTestLink(t); };
    Linking.getInitialURL().then(take).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => take(e.url));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (state !== 'staff') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update BuyBack</H1><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'connect') return <Connect done={check} />;
  if (state === 'locked') return <Screen><H1>BuyBack is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main staff={state === 'staff'} meta={meta} testLink={testLink} connect={() => setState('connect')} disconnect={async () => { await clearAll(); setState('seller'); }} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="auto" /><Root /></ThemeProvider></SafeAreaProvider>;
}
