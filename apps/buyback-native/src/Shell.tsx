import { useEffect, useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from './session';
import { useMe } from './auth';
import { PageFrame, Route, useNav, useReturn } from './nav';
import { Group, Icon, Pressy, Sheet, useTheme, type IconName } from './ui';
import { HIT, space, type } from './theme';
import { isStaff, portalsFor, startPortal, type Portal, type Tab } from './portals/menu';
import { More } from './screens/More';
import { People, Reports } from './screens/admin/Tabs';

// The app's frame: a bar with the portal's name, the pages, and the tabs. The tabs sit at the bottom on a phone and down the side on a
// tablet, on an unfolded phone and on a phone held sideways, where height is short.
const Tabs = createBottomTabNavigator<Record<string, { hash: string; n: number } | undefined>>();
type Counts = Partial<Record<NonNullable<Tab['badge']>, number>>;

/** The counts on the tabs and the bell, read once a minute while staff are signed in. */
function useCounts(on: boolean): Counts {
  const [n, setN] = useState<Counts>({});
  const load = async () => {
    const r = await api.get<{ today: { alerts_unread?: number; leads?: { pool?: number }; sales?: { bench?: number; returns?: number }; payouts?: { due?: number }; ids_pending?: number } | null }>('staff', '/staff/today');
    const t = r.ok ? r.data.today : null;
    if (t) setN({ leads: t.leads?.pool ?? 0, bench: (t.sales?.bench ?? 0) + (t.sales?.returns ?? 0), payouts: t.payouts?.due ?? 0, ids: t.ids_pending ?? 0, alerts: t.alerts_unread ?? 0 });
  };
  useReturn(() => { if (on) void load(); });
  useEffect(() => { if (!on) { setN({}); return; } void load(); const t = setInterval(() => { void load(); }, 60_000); return () => clearInterval(t); }, [on]);
  return n;
}

function BarButton({ icon, label, onPress, dot }: { icon: IconName; label: string; onPress: () => void; dot?: boolean }) {
  const { c } = useTheme();
  return <Pressy label={dot ? `${label}, new` : label} onPress={onPress}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={c.text} />{dot ? <View style={{ position: 'absolute', top: 9, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent }} /> : null}</View></Pressy>;
}

function TopBar({ portal, all, pick, counts, seller }: { portal: Portal; all: Portal[]; pick: (p: Portal) => void; counts: Counts; seller: boolean }) {
  const { c } = useTheme(); const i = useSafeAreaInsets(); const { open } = useNav(); const [sheet, setSheet] = useState(false);
  const name = <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: HIT }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{portal.id === 'public' ? 'BuyBack Program' : portal.label}</Text>{all.length > 1 ? <Icon name="down" size={18} color={c.text2} /> : null}</View>;
  return (
    <View style={{ paddingTop: i.top, paddingRight: i.right, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.l, paddingRight: space.s, minHeight: 48 }}>
        {all.length > 1 ? <Pressy label={`${portal.label} portal. Change portal`} onPress={() => setSheet(true)}>{name}</Pressy> : name}
        <View style={{ flexDirection: 'row' }}>
          {portal.role === 'public' ? <><BarButton icon="search" label="Search" onPress={() => open('/search')} />{seller ? <BarButton icon="bell" label="Updates" onPress={() => open('/account/updates')} /> : null}</>
            : portal.role !== 'investor' ? <><BarButton icon="todo" label="To do" onPress={() => open('/staff/todos')} /><BarButton icon="bell" label="Alerts" dot={!!counts.alerts} onPress={() => open('/staff/alerts')} /></> : null}
        </View>
      </View>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Change portal">
        <Group items={all.map((p) => ({ title: p.label, icon: p.icon, detail: p.about, trailing: p.id === portal.id ? 'Open now' : undefined, onPress: () => { setSheet(false); pick(p); } }))} />
      </Sheet>
    </View>
  );
}

function TabBody({ portal, tab, route }: { portal: Portal; tab: Tab; route: { params?: { hash?: string; n?: number } } }) {
  return <PageFrame>{tab.path ? <Route path={tab.path} hash={route.params?.hash} n={route.params?.n} /> : tab.id === 'reports' ? <Reports /> : tab.id === 'people' ? <People /> : <More portal={portal} />}</PageFrame>;
}

export function Shell() {
  const { roles } = useMe(); const { c } = useTheme(); const { portal: chosen, setPortal } = useNav(); const { width, height } = useWindowDimensions(); const i = useSafeAreaInsets();
  const key = roles.join(); const all = useMemo(() => portalsFor(key.split(',')), [key]);
  const portal = all.find((p) => p.id === chosen?.id) ?? all.find((p) => p.id === startPortal(roles)) ?? all[0]!;
  useEffect(() => { setPortal(all.find((p) => p.id === startPortal(key.split(','))) ?? all[0]!); }, [key, all, setPortal]);
  const counts = useCounts(isStaff(roles));
  const side = width >= 768 || (width > height && width >= 600); const short = height < 480;
  return (
    <Tabs.Navigator key={portal.id} backBehavior="initialRoute" screenOptions={{
      header: () => <TopBar portal={portal} all={all} pick={setPortal} counts={counts} seller={roles.includes('seller')} />,
      tabBarPosition: side ? 'left' : 'bottom', tabBarVariant: side ? 'material' : 'uikit', tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.text2, tabBarActiveBackgroundColor: side ? c.surface : undefined, tabBarHideOnKeyboard: true,
      tabBarStyle: side ? { backgroundColor: c.card, borderColor: c.line, minWidth: 88 + i.left, paddingTop: short ? 0 : undefined } : { backgroundColor: c.card, borderTopColor: c.line, height: 56 + i.bottom },
      tabBarItemStyle: side && short ? { height: 60, marginVertical: 0 } : undefined, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' }, sceneStyle: { backgroundColor: c.bg }, tabBarBadgeStyle: { backgroundColor: c.accent, color: '#0F1B2D' }
    }}>
      {portal.tabs.map((t) => (
        <Tabs.Screen key={t.id} name={t.id} options={{ title: t.label, tabBarIcon: ({ color }) => <Icon name={t.icon} size={23} color={color} />, tabBarBadge: t.badge && counts[t.badge] ? counts[t.badge]! > 99 ? '99+' : counts[t.badge] : undefined }}>
          {({ route }) => <TabBody portal={portal} tab={t} route={route} />}
        </Tabs.Screen>
      ))}
    </Tabs.Navigator>
  );
}
