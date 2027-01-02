import 'server-only';
import type { SaleData } from '@/features/seller/SaleView';
import { rpc } from './db';
import { textPdf } from '@/lib/pdf';

/** The certified copy of a signed bill of sale: the signed wording, then who signed, when, and the text's fingerprint. copy: an earlier one that was signed again
 *  (0179); each page says that it is replaced. */
export async function billOfSalePdf(saleId: string, s: SaleData, copy: string | null = null): Promise<Response> {
  type Copy = { body: string; sha256: string; signer_name: string; signed_at: string; replaced_at?: string } | null;
  const a = copy ? await rpc<Copy>('agreement_old_copy', { p_sale: saleId, p_id: copy }) : await rpc<Copy>('agreement_copy', { p_sale: saleId });
  if (!a) return new Response('Not found', { status: 404 });
  const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso)), at = day(a.signed_at);
  const gone = a.replaced_at ? `REPLACED on ${day(a.replaced_at)} (Toronto time). This copy is no longer in force.` : null;
  const body = `${gone ? `${gone}\n\n\n` : ''}${a.body}\n\n\nSigned electronically by ${a.signer_name} on ${at} (Toronto time).\nSigned for the buyer: BuyBack Program.`;
  const pdf = textPdf(`BuyBack Program: ${gone ? 'REPLACED, ' : ''}certified copy, sale ${s.code}`, body, [...(gone ? [gone] : []), `Certified copy of the bill of sale for sale ${s.code}. Fingerprint (SHA-256) of the signed text:`, a.sha256]);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="bill-of-sale-${s.code}${gone ? '-replaced' : ''}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}
