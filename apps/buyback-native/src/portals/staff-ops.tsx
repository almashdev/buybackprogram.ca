import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Route } from '../nav';
import { Settings } from '../screens/Settings';

/** Intake: the board, alerts and settings. Finance: money, payouts, disputes and More (ID checks, risk, accounting, settings). */
export const staffOpsPortals: Portal[] = [
  { id: 'intake', label: 'Intake', role: 'intake', tabs: [
    { id: 'intake', label: 'Intake', render: () => <Route path="/staff/intake" /> },
    { id: 'alerts', label: 'Alerts', render: () => <Route path="/staff/alerts" /> },
    { id: 'settings', label: 'Settings', render: () => <Settings /> }] },
  { id: 'finance', label: 'Finance', role: 'finance', tabs: [
    { id: 'money', label: 'Money', render: () => <Route path="/staff/money" /> },
    { id: 'payouts', label: 'Payouts', render: () => <Route path="/staff/payouts" /> },
    { id: 'disputes', label: 'Disputes', render: () => <Route path="/staff/disputes" /> },
    { id: 'more', label: 'More', render: () => <Settings /> }] }
];
