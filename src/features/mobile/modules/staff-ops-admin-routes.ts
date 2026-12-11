import 'server-only';
import { MobileError, type Handler } from '../registry';
import { ADMIN_ACTIONS } from './staff-ops-admin';
import { shapeAction } from './staff-ops-shape';

// The Admin actions of the staff pages (staff-ops-admin.ts). Same values as the website's forms, run as admin_do: the database
// refuses anyone who is not an Admin, whatever the app sends. A phone key must be able to write.
export const staffOpsAdminHandlers: Handler[] = [
  { method: 'POST', pattern: '/staff/ops/admin/do', auth: 'staff', perMinute: 30, write: true, run: async (c) => {
    const b = (c.body && typeof c.body === 'object' ? c.body : {}) as { name?: unknown; values?: unknown };
    const name = typeof b.name === 'string' ? b.name : '';
    const r = shapeAction(name, b.values, ADMIN_ACTIONS);
    if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    return c.asStaff('admin_do', name, r.params);
  } }
];
