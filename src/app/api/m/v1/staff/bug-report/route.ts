import { bugReportRoute, type Reporter } from '@/server/bug-report';
import { callerOf } from '@/features/mobile/modules/files-upload';
import { door } from '@/server/db';

// "Report a bug" from the app: the website's route with the phone key in place of the session. Its own route file because a picture
// is far larger than the module route's body limit.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const c = await callerOf(req);
  if (c instanceof Response) return c;
  const who = async (): Promise<Reporter> => ({ id: c.staff_id, aal: 'aal2', role: (await door<{ role: string }>({ id: c.staff_id, aal: 'aal2' }, 'staff_read', 'whoami')).role });
  return bugReportRoute(who)(req);
}
