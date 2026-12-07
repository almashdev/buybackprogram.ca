import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Route } from '../nav';

/** The seller portal's tabs (REQ-094). The portal has role "public" so every visitor sees "Account"; each tab shows the sign-in
 *  (SellerAccount) while nobody is signed in, and the seller page once the seller is. */
export const sellerPortals: Portal[] = [
  { id: 'seller', label: 'Account', role: 'public', tabs: [
    { id: 'sales', label: 'Sales', render: () => <Route path="/account" /> },
    { id: 'rewards', label: 'Rewards', render: () => <Route path="/account/rewards" /> },
    { id: 'updates', label: 'Updates', render: () => <Route path="/account/updates" /> },
    { id: 'profile', label: 'Profile', render: () => <Route path="/account/profile" /> }
  ] }
];
