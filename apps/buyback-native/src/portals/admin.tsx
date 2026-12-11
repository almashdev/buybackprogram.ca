import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Route } from '../nav';
import { More, Switcher } from '../screens/admin/Tabs';

/** The admin and investor portals' tabs (REQ-094). Each tab renders a site path with <Route path="/..." />. */
export const adminPortals: Portal[] = [
  { id: 'admin', label: 'Admin', role: 'admin', tabs: [
    { id: 'overview', label: 'Overview', render: () => <Route path="/admin" /> },
    { id: 'people', label: 'People', render: () => <Switcher items={[{ label: 'Staff access', path: '/admin/staff-access' }, { label: 'Phone keys', path: '/admin/api' }]} /> },
    { id: 'reports', label: 'Reports', render: () => <Switcher items={[{ label: 'KPIs', path: '/admin/kpis' }, { label: 'Growth', path: '/admin/growth' }, { label: 'Usage', path: '/admin/usage' }]} /> },
    { id: 'settings', label: 'Settings', render: () => <Route path="/admin/settings" /> },
    { id: 'more', label: 'More', render: () => <More /> }
  ] },
  { id: 'investor', label: 'Investor', role: 'investor', tabs: [
    { id: 'overview', label: 'Overview', render: () => <Route path="/investor" /> },
    { id: 'updates', label: 'Updates', render: () => <Route path="/investor/updates" /> },
    { id: 'documents', label: 'Documents', render: () => <Route path="/investor/documents" /> }
  ] }
];
