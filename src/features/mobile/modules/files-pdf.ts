import 'server-only';
import { adminVersionGet } from '@almash/kit/investor';
import { env } from '@/lib/env';
import { door, rpc } from '@/server/db';
import { store } from '@/server/files';
import { investorDeps } from '@/server/investor';
import type { Invoice } from '@/features/invoices/doc';
import { invoicePdf } from '@/server/invoices';
import type { StaffStatement } from '@/features/partner-statements/doc';
import { partnerStatementPdf } from '@/server/partner-statement';
import { accountingPdf, pdfResponse, statementPdf, type StatementData } from '@/server/staff-pdf';
import { isDay, isView } from '@/features/ledger/ledger';
import { MobileError, type Handler } from '../registry';
import { UUID } from '../contract';
import { checkPdf, readPdfWhat, signPdf, type PdfWhat } from './files-token';

// REQ-094: company files open in the app's native PDF viewer. The viewer fetches an https address, so a statement or an
// Accounting PDF is a short-lived signed link to /api/m/v1/files/pdf, and an investor document is the kit's own five minute
// signed link. The link is made only for Finance or Admin; the route reads the data again as that person, and the database
// refuses anyone else.
const finance = async (staffId: string) => {
  const w = await door({ id: staffId, aal: 'aal2' }, 'staff_read', 'whoami', {}) as { role?: string };
  return w.role === 'admin' || w.role === 'finance';
};
const noFile = () => new MobileError('That file was not found.', 'not_found', 404);

/** Make the file a link describes, as that person (the route and its tests share this). */
export async function makePdf(staffId: string, what: PdfWhat): Promise<Response> {
  if (what.k === 'sale_file') {
    // a label or another PDF of a sale: the database says who may open it, as on /files/<id>
    const d = await rpc<{ key: string; content_type: string } | null>('document_open', { p_id: what.id, p_staff: staffId, p_seller: null, p_sale_token: null }), f = d ? await store().get(d.key) : null;
    if (!d || !f || d.content_type !== 'application/pdf') return new Response('Not found', { status: 404 });
    return new Response(f.body as BodyInit, { headers: { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  }
  if (what.k === 'invoice') {
    // Sales too, for an invoice of their own lead: the database says who may open it
    const i = await door({ id: staffId, aal: 'aal2' }, 'staff_read', 'invoice', { id: what.id }).catch(() => null) as unknown as Invoice | null;
    return i ? invoicePdf(what.version === 'draft' && i.draft ? i.draft : i.doc) : new Response('Not found', { status: 404 });
  }
  if (!(await finance(staffId))) return new Response('Not found', { status: 404 });
  if (what.k === 'partner_statement') {
    const s = await door({ id: staffId, aal: 'aal2' }, 'staff_read', 'partner_statement_get', { id: what.id }) as unknown as StaffStatement | null;
    return s ? partnerStatementPdf(s, s.partner) : new Response('Not found', { status: 404 });
  }
  const as = (name: string, p: Record<string, unknown>) => door({ id: staffId, aal: 'aal2' }, 'staff_read', name, p);
  if (what.k === 'statement') return pdfResponse(statementPdf(await as('money_view', { month: what.month }) as unknown as StatementData, what.month));
  const view = isView(what.view) ? what.view : 'tb';
  const q = { view, ...(what.from && isDay(what.from) ? { from: what.from } : {}), ...(what.to && isDay(what.to) ? { to: what.to } : {}), ...(what.account ? { account: what.account } : {}) };
  return pdfResponse(accountingPdf(view, await as('accounting', q) as Record<string, unknown>));
}
export const pdfFromToken = (t: string | null) => checkPdf(t, env.sessionSecret);

export const filesHandlers: Handler[] = [
  // The address of one company PDF: a statement, an Accounting view, or an investor document version (Admin).
  { method: 'POST', pattern: '/staff/files/link', auth: 'staff', perMinute: 30, run: async (c) => {
    const staffId = c.staff!.staff_id;
    const b = c.body && typeof c.body === 'object' ? (c.body as Record<string, unknown>) : {};
    if (b.kind === 'investor') {
      const w = await c.asStaff<{ role?: string }>('staff_read', 'whoami');
      if (w.role !== 'admin') throw new MobileError('This is for Admin.', 'refused', 403);
      const version = String(b.version ?? '');
      if (!UUID.test(version)) throw noFile();
      const d = investorDeps();
      const v = await d.call<{ file_kind: string; link_url: string | null }>('admin_version', { staff: staffId, version }).catch(() => null);
      if (!v) throw noFile();
      if (v.file_kind === 'link') { if (!v.link_url || !/^https:\/\//.test(v.link_url)) throw noFile(); return { kind: 'link', url: v.link_url }; }
      const r = await adminVersionGet(d, staffId, version);
      const to = r.headers.get('location');
      if (!to) throw noFile();
      return { kind: 'pdf', url: new URL(to, env.appUrl).toString() };
    }
    const what = readPdfWhat(b);
    if (!what) throw new MobileError('Choose a month or a view first.', 'bad_request', 400);
    if (what.k !== 'sale_file' && what.k !== 'invoice' && !(await finance(staffId))) throw new MobileError('This is for Finance and Admin.', 'refused', 403);
    const t = signPdf(staffId, what, env.sessionSecret);
    if (!t) throw new MobileError('Files are not turned on yet. Ask an Admin.', 'refused', 422);
    return { kind: 'pdf', url: `${env.appUrl}/api/m/v1/files/pdf?t=${encodeURIComponent(t)}` };
  } }
];
