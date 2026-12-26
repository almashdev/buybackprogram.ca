import 'server-only';
import { DbError, refusalMessage } from '@almash/kit/db';
import { createBugReportRoute } from '@almash/kit/bug-report/route';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { env } from '@/lib/env';
import { door } from './db';
import { store } from './files';
import { allowed } from './forms';
import { rpc } from './uploads';

// "Report a bug" (kit bug-report, REQ-112), one route behind the website's button and the app's form: a report with its pictures, a
// picture ahead of its report, and a report whose pictures are there already. `staff` says who is asking (the session, or the app's
// key). The pictures are private; the database checks the rest and makes an urgent To do for "blocks my work".
export interface Reporter { id: string; aal: 'aal1' | 'aal2' | null; role: string }
const said = (e: unknown) => e instanceof DbError && ['P0001', '42501', '22023', '54000'].includes(e.code ?? '');
export const bugReportRoute = (staff: (req: Request) => Promise<Reporter | null>) => createBugReportRoute<Reporter>({
  staff, origin: env.appUrl, portals: ['staff', 'admin'], schema: SCHEMA_MARKER, rpc,
  room: (who) => allowed('bug-shot', who.id, 60, '1 hour'),
  put: (path, bytes, mime) => store().put(path, bytes, mime),
  drop: (path) => store().delete(path),
  create: async (who, report) => {
    try {
      const r = await door<{ number?: string } | null>({ id: who.id, aal: who.aal }, 'staff_do', 'bug_report', { ...report, portal: who.role === 'admin' ? 'admin' : 'staff' });
      return { ok: true, number: r?.number };
    } catch (e) { if (said(e)) return { ok: false, message: refusalMessage(e) }; throw e; }
  }
});
