import { bugReportRoute } from '@/server/bug-report';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
export const POST = bugReportRoute(async () => { const s = await getStaff(); return s && !s.suspended ? { id: s.id, aal: s.aal, role: s.role } : null; });
