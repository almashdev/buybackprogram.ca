import { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from './session';
import { useMe } from './auth';
import type { BarItem } from '@almash/kit/native-app/bar';
import { setCounts, useCounted, type Counts } from './bar';
import { Route, TabFrame, useNav, useReturn } from './nav';
import { BAR, sideTabs, tabsHeight } from './layout';
import { Icon, useTheme } from './ui';
import { ON_ACCENT } from './theme';
import { isList, isStaff, portalsFor, startPortal, type Portal, type Tab } from './portals/menu';
import { More } from './screens/More';
import { People, Reports } from './screens/admin/Tabs';

// The app's frame: the pages, each with its bar, and the tabs. The tabs sit at the bottom of a narrow window and down the side of a
// wide or low one (./layout), worked out at every drawing, so a phone that folds or opens keeps its page and only the frame moves.
const Tabs = createBottomTabNavigator<Record<string, { hash: string; n: number } | undefined>>();

/** The counts on the tabs and the bell (src/bar.tsx shows them), read once a minute while staff are signed in. */
function useCounts(on: boolean): Counts {
  const n = useCounted();
  const load = async () => {
    const r = await api.get<{ today: { alerts_unread?: number; leads?: { pool?: number }; inbox?: number; sales?: { bench?: number; returns?: number }; payouts?: { due?: number }; ids_pending?: number } | null }>('staff', '/staff/today');
    const t = r.ok ? r.data.today : null;
    if (t) setCounts({ leads: t.leads?.pool ?? 0, inbox: t.inbox ?? 0, bench: (t.sales?.bench ?? 0) + (t.sales?.returns ?? 0), payouts: t.payouts?.due ?? 0, ids: t.ids_pending ?? 0, alerts: t.alerts_unread ?? 0 });
  };
  useReturn(() => { if (on) void load(); });
  useEffect(() => { if (!on) { setCounts({}); return; } void load(); const t = setInterval(() => { void load(); }, 60_000); return () => clearInterval(t); }, [on]);
  return n;
}

function TabBody({ portal, tab, portals, route }: { portal: Portal; tab: Tab; portals: BarItem | null; route: { params?: { hash?: string; n?: number } } }) {
  const { roles } = useMe();
  // the first tab of the customer side is the shop window: it carries the name of the house
  const bar = { at: { tab: `${portal.id}:${tab.id}` }, title: tab.path === '/' ? 'BuyBack Program' : tab.label, extra: { portals } };
  return <TabFrame master={isList(tab, roles)} bar={bar}>{tab.path ? <Route path={tab.path} hash={route.params?.hash} n={route.params?.n} /> : tab.id === 'reports' ? <Reports /> : tab.id === 'people' ? <People /> : <More portal={portal} />}</TabFrame>;
}

export function Shell() {
  const { roles } = useMe(); const { c } = useTheme(); const { portal: chosen, setPortal } = useNav(); const { width, height, fontScale } = useWindowDimensions(); const i = useSafeAreaInsets();
  const key = roles.join(); const all = useMemo(() => portalsFor(key.split(',')), [key]);
  const portal = all.find((p) => p.id === chosen?.id) ?? all.find((p) => p.id === startPortal(roles)) ?? all[0]!;
  useEffect(() => { setPortal(all.find((p) => p.id === startPortal(key.split(','))) ?? all[0]!); }, [key, all, setPortal]);
  const counts = useCounts(isStaff(roles));
  const portals: BarItem | null = all.length > 1 ? { label: `${portal.label} portal. Change portal`, items: all.map((p) => ({ label: p.label, on: p.id === portal.id, onPress: () => setPortal(p) })) } : null;
  const side = sideTabs(width, height), short = height < 480;
  const big = Math.min(Math.max(fontScale, 1), 1.2); // larger text: the bar grows with its labels, up to where five of them still fit
  return (
    <Tabs.Navigator key={portal.id} backBehavior="initialRoute" screenOptions={{
      headerShown: false, // each tab has its own bar (src/bar.tsx)
      tabBarPosition: side ? 'left' : 'bottom', tabBarVariant: side ? 'material' : 'uikit', tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.text2, tabBarActiveBackgroundColor: side ? c.surface : undefined, tabBarHideOnKeyboard: true,
      tabBarStyle: side ? { backgroundColor: c.card, borderColor: c.line, width: BAR + i.left, paddingStart: 2 + i.left, paddingEnd: 2, ...(short ? { paddingTop: i.top } : {}) /* a key with no value would take away the bar's own room under the clock */ } : { backgroundColor: c.card, borderTopColor: c.line, height: tabsHeight(fontScale) + i.bottom, paddingLeft: i.left, paddingRight: i.right },
      // style-allow: 11 is the phone's own size for the words under tab icons
      tabBarItemStyle: side && short ? { height: 60, marginVertical: 0 } : undefined, tabBarAllowFontScaling: false, tabBarLabelStyle: { fontSize: side ? 11 : 11 * big, fontWeight: '600' }, sceneStyle: { backgroundColor: c.bg }
    }}>
      {portal.tabs.map((t) => { const n = (t.badge && counts[t.badge]) || 0; return (
        <Tabs.Screen key={t.id} name={t.id} options={{ title: t.label, tabBarIcon: ({ color }) => <Icon name={t.icon} size={23} color={color} />, tabBarBadge: n > 99 ? '99+' : n || undefined,
          // style-allow: 11 is the phone's own size for a count on a tab icon
          tabBarBadgeStyle: { backgroundColor: c.accent, color: ON_ACCENT, fontSize: 11, minWidth: n > 99 ? 32 : n > 9 ? 26 : 18 } }}>
          {({ route }) => <TabBody portal={portal} tab={t} portals={portals} route={route} />}
        </Tabs.Screen>
      ); })}
    </Tabs.Navigator>
  );
}
