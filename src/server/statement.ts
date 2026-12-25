import 'server-only';
import type { SaleData } from '@/features/seller/SaleView';
import { textPdf } from '@/lib/pdf';

const money = (c: number | null | undefined) => (c === null || c === undefined ? '' : `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const day = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long' }).format(new Date(iso)) : 'not yet');

/** The statement of a bulk deal as a PDF: every device, offered and paid, the reason for a change, the erasure record. */
export function bulkStatementText(s: SaleData): string | null {
  const t = s.statement;
  if (!t) return null;
  const head = [
    'STATEMENT', '', `Sale ${t.code}. ${t.company ?? ''}`.trim(), t.signer ? `Signed for the seller by ${t.signer}${t.signer_title ? `, ${t.signer_title}` : ''}, on ${day(t.accepted_at)}.` : '',
    `Received ${day(t.received_at)}. Inspected ${day(t.inspected_at)}. Paid ${day(t.paid_at)}${t.payout_ref ? `, reference ending ${t.payout_ref}` : ''}.`, '',
    `Offered for the list: ${money(t.offered_cents)}`, `Final price: ${money(t.final_cents)}`, `Paid: ${money(t.paid_cents)}`,
    `Devices on the list: ${t.devices.length}. Repriced after inspection: ${t.lowered}. Not in the shipment: ${t.missing}. Not bought (locked or other reason): ${t.not_bought}. Erased by us: ${t.wiped}.`, '', 'DEVICES', '',
  ];
  const rows = t.devices.map((d) => `${d.n}. ${d.model}${d.storage ? ` ${d.storage}` : ''}${d.id_tail ? ` (ID ending ${d.id_tail})` : ''}. Listed as ${d.quoted}${d.graded ? `, graded ${d.graded}` : ''}. Offered ${money(d.offered_cents)}, paid ${money(d.final_cents ?? 0)}${d.change_cents ? ` (change ${money(d.change_cents)})` : ''}.${d.note ? ` ${d.note}.` : ''}${d.missing ? '' : d.wiped ? ' Erased.' : d.final_cents === 0 ? ' Not erased (not bought).' : ' Not erased yet.'}`);
  return [...head, ...rows, '', 'Every device we buy is erased before it is resold or recycled. Keep this statement for your asset records.'].join('\n');
}

export function bulkStatementPdf(s: SaleData): Response {
  const body = bulkStatementText(s);
  if (!body) return new Response('Not found', { status: 404 });
  const pdf = textPdf(`BuyBack Program: statement, sale ${s.code}`, body, [`Statement for sale ${s.code}, made ${day(new Date().toISOString())}.`, 'BuyBack Program, buybackprogram.ca']);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="statement-${s.code}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}
