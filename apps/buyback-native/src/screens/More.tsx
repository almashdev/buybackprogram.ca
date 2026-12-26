import Constants from 'expo-constants';
import { P, Group, H1, Screen } from '../ui';
import { useMe } from '../auth';
import { useNav } from '../nav';
import { ADMIN_MENU, PUBLIC_MENU, STAFF_MENU, groupsFor, type Portal } from '../portals/menu';

/** The More tab of every portal: the pages that are not tabs, in groups, then this phone's settings. */
export function More({ portal }: { portal: Portal }) {
  const { open } = useNav(); const { roles, staffName } = useMe();
  const pub = portal.role === 'public';
  const groups: Array<{ title: string; items: Array<{ to: string; label: string; icon: (typeof PUBLIC_MENU)[number]['items'][number]['icon'] }> }> =
    pub ? PUBLIC_MENU : portal.role === 'admin' ? groupsFor(ADMIN_MENU, roles, portal) : groupsFor(STAFF_MENU, roles, portal);
  return (
    <Screen>
      <H1>More</H1>
      {groups.map((g) => <Group key={g.title} title={g.title} items={g.items.map((i) => ({ title: i.label, icon: i.icon, onPress: () => open(i.to) }))} />)}
      <Group title="This app" items={[
        { title: 'App settings', icon: 'settings', detail: pub ? undefined : 'Alerts, Face ID and signing out of this phone', onPress: () => open('/app/settings') },
        ...(pub ? [] : portal.role === 'investor' ? [] : [{ title: 'Report a bug', icon: 'flag' as const, detail: 'With pictures', onPress: () => open('/app/report-bug') }]),
        ...(pub && !staffName ? [{ title: 'Staff sign-in', icon: 'shield' as const, onPress: () => open('/sign-in') }] : []),
        ...(pub && !roles.includes('investor') ? [{ title: 'Investor sign-in', icon: 'trend' as const, onPress: () => open('/investor/sign-in') }] : [])]} />
      <P quiet>{`BuyBack Program app, version ${Constants.expoConfig?.version ?? '1.0.0'}`}</P>
    </Screen>
  );
}
