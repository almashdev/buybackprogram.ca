import { View } from 'react-native';
import { useNav } from '../../nav';
import { PullActionsList, Row, useTheme } from '../../ui';
import { space } from '../../theme';

// The site's footer links: everything that is not a tab.
export const MORE: Array<[string, string]> = [['Sell for a business', '/business'], ['About', '/about'], ['FAQ', '/faq'], ['Contact', '/contact'], ['Guides', '/guides'], ['Sell or trade in?', '/compare'], ['Blog', '/blog'], ['Careers', '/careers'], ['Events', '/events'], ['Notes', '/notes'], ['Used devices in stock', '/buy'], ['Where we buy', '/in'], ['Français', '/fr'], ['Search', '/search'], ['Privacy policy', '/privacy'], ['Terms of use', '/terms'], ['Cancel a sale', '/cancellation'], ['Staff sign-in', '/sign-in'], ['Investor portal', '/investor/sign-in']];
export function More() {
  const { open } = useNav(); const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg }}><PullActionsList<[string, string]> data={MORE} keyExtractor={(m) => m[1]} onRefresh={() => {}} hasSearch onSearch={() => open('/search')} actions={[{ id: 'search', label: 'Search' }, { id: 'contact', label: 'Contact' }]} onAction={(id) => open(id === 'search' ? '/search' : '/contact')}
    contentContainerStyle={{ padding: space.l }} renderItem={({ item }) => <Row title={item[0]} onPress={() => open(item[1])} />} /></View>;
}
