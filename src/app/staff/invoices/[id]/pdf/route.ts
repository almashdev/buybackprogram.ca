import type { Invoice } from '@/features/invoices/doc';
import { invoicePdf } from '@/server/invoices';
import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
/** The PDF of an invoice for staff: what was sent (?v= an older version), or the draft. The database says who may open it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getStaff(), { id } = await params, v = new URL(req.url).searchParams.get('v') ?? '';
  const no = new Response('Not found', { status: 404 });
  if (!me || me.suspended || !/^[0-9a-f-]{36}$/.test(id)) return no;
  const i = await ask<Invoice>('staff_read', 'invoice', { id, ...(/^\d{1,4}$/.test(v) ? { version: v } : {}) }).catch(() => null);
  return i ? invoicePdf(v === 'draft' && i.draft ? i.draft : i.doc) : no;
}
