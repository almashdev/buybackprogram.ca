import 'server-only';
import { cadExact } from '@/lib/cad';
import { longDate } from '@/lib/dates';
import { brandedPdf } from '@/lib/pdf';
import { METHODS, TOKEN, taxLabel, type Doc } from '@/features/invoices/doc';
import { rpc } from './db';

/** The invoice behind a private link, or null: a draft, a wrong link and no link look the same. */
export const invoiceByToken = async (token: string): Promise<Doc | null> => (TOKEN.test(token) ? rpc<Doc | null>('invoice_page', { p_token: token }) : null);

/** The PDF copy: the staff page, the recipient's page and the phone app give the same file. */
export function invoicePdf(d: Doc): Response {
  const dead = d.state === 'void' || d.replaced, sum = (k: string, c: number) => [k, '', '', cadExact(c)];
  const facts: Array<[string, string]> = [['From', d.from.name], ['', d.from.address], ['GST/HST number', d.hst_cents ? d.from.hst_number ?? '' : ''], ['To', d.to.company ?? d.to.name ?? ''], ['', d.to.company ? d.to.name ?? '' : ''], ['', (d.to.address ?? '').replace(/\s*\n\s*/g, ', ')], ['', d.to.email ?? ''],
    ['Date', longDate(d.issued_on)], ['Due', longDate(d.due_on)]];
  const pdf = brandedPdf({
    title: d.sent ? `Invoice ${d.number}` : 'Invoice, draft',
    intro: d.state === 'void' ? 'CANCELLED. There is nothing to pay.' : d.replaced ? `Version ${d.version}. A newer version replaces this one.` : !d.sent ? 'This is a draft. It was not sent.' : [d.version > 1 ? `Version ${d.version}.` : '', d.state === 'paid' ? 'Paid in full. Thank you.' : `To pay: ${cadExact(d.owed_cents)}.`].filter(Boolean).join(' '),
    facts: facts.filter(([, v]) => v),
    head: ['For', 'Quantity', 'Price', 'Amount'], widths: [288, 60, 84, 84],
    rows: [...d.lines.map((l) => [l.hst || !d.hst_cents ? l.description : `${l.description} (no HST)`, String(l.quantity), cadExact(l.unit_cents), cadExact(l.amount_cents)]),
      ...(d.hst_cents ? [sum('Before tax', d.subtotal_cents), sum(taxLabel(d.hst_bps), d.hst_cents)] : []), sum('Total', d.total_cents),
      ...(dead ? [] : d.payments.map((p) => sum(`Paid ${longDate(p.on)}, ${METHODS[p.method]}`, -p.amount_cents))), ...(!dead && d.sent && d.paid_cents ? [sum('To pay', d.owed_cents)] : [])],
    notes: [...(d.notes ? [d.notes, ''] : []), ...(!dead && d.owed_cents > 0 ? [d.pay.etransfer ? `Interac e-Transfer to ${d.pay.etransfer}. Write ${d.sent ? d.number : 'the invoice number'} in the message.` : '', d.pay.bank ?? ''].filter(Boolean) : [])]
  });
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${d.sent ? d.number.toLowerCase() : 'invoice-draft'}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
