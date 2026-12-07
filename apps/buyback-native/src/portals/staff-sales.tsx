import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Route } from '../nav';

/** The Sales portal: Dashboard, Leads, Chats, To do and More (the home hub with the menu of every other page). */
export const staffSalesPortals: Portal[] = [
  { id: 'sales', label: 'Sales', role: 'sales', tabs: [
    { id: 'dashboard', label: 'Dashboard', render: () => <Route path="/staff/dashboard" /> },
    { id: 'leads', label: 'Leads', render: () => <Route path="/staff/leads" /> },
    { id: 'chats', label: 'Chats', render: () => <Route path="/staff/chats" /> },
    { id: 'todo', label: 'To do', render: () => <Route path="/staff/todos" /> },
    { id: 'more', label: 'More', render: () => <Route path="/staff" /> }
  ] }
];
