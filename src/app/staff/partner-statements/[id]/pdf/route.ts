import type { StaffStatement } from '@/features/partner-statements/doc';
import { partnerStatementPdf } from '@/server/partner-statement';
import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
/** A partner statement as a PDF, for Finance and Admin: the database says who may open it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getStaff(), { id } = await params, no = new Response('Not found', { status: 404 });
  if (!me || me.suspended || !/^[0-9a-f-]{36}$/.test(id)) return no;
  const s = await ask<StaffStatement | null>('staff_read', 'partner_statement_get', { id }).catch(() => null);
  return s ? partnerStatementPdf(s, s.partner) : no;
}
