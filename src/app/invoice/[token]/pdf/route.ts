import { invoiceByToken, invoicePdf } from '@/server/invoices';

export const dynamic = 'force-dynamic';
/** The PDF copy for the person who pays, by the same private link as the page. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await invoiceByToken((await params).token);
  return d ? invoicePdf(d) : new Response('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
}
