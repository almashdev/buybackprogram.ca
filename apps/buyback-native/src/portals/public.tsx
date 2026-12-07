import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Route } from '../nav';
import { More } from '../screens/public/More';

/** The public portal: everyone sees it. Sell (the home page with the estimator), the devices we buy, the shop, how it works, and More (the site's footer links). */
export const publicPortals: Portal[] = [{ id: 'public', label: 'BuyBack', role: 'public', tabs: [
  { id: 'sell', label: 'Sell', render: () => <Route path="/" /> },
  { id: 'devices', label: 'Devices', render: () => <Route path="/devices" /> },
  { id: 'shop', label: 'Shop', render: () => <Route path="/shop" /> },
  { id: 'how', label: 'How it works', render: () => <Route path="/how-it-works" /> },
  { id: 'more', label: 'More', render: () => <More /> }
] }];
