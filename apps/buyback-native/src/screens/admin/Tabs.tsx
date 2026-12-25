import { useState } from 'react';
import { View } from 'react-native';
import { Route } from '../../nav';
import { space } from '../../theme';
import { Segments } from '../../ui';

/** A tab that holds a few site pages and switches between them. */
function Switcher({ items }: { items: Array<{ label: string; path: string }> }) {
  const [at, setAt] = useState(items[0]!.path);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.l, paddingBottom: space.xs }}><Segments value={at} onPick={setAt} items={items.map((x) => ({ id: x.path, label: x.label }))} /></View>
      <View style={{ flex: 1 }}><Route path={at} /></View>
    </View>
  );
}
export const Reports = () => <Switcher items={[{ label: 'KPIs', path: '/admin/kpis' }, { label: 'Growth', path: '/admin/growth' }, { label: 'Usage', path: '/admin/usage' }]} />;
export const People = () => <Switcher items={[{ label: 'Staff access', path: '/admin/staff-access' }, { label: 'API and connector', path: '/admin/api' }]} />;
