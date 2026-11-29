import 'server-only';
import type { SaleData } from '@/features/seller/SaleView';
import { rpc } from './db';
import { textPdf } from '@/lib/pdf';

/** The certified copy of a signed bill of sale: the signed wording, then who signed, when, and the text's fingerprint. */
export async function billOfSalePdf(saleId: string, s: SaleData): Promise<Response> {
  const a = await rpc<{ body: string; sha256: string; signer_name: string; signed_at: string } | null>('agreement_copy', { p_sale: saleId });
  if (!a) return new Response('Not found', { status: 404 });
  const at = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }).format(new Date(a.signed_at));
  const body = `${a.body}\n\n\nSigned electronically by ${a.signer_name} on ${at} (Toronto time).\nSigned for the buyer: BuyBack Program.`;
  const pdf = textPdf(`BuyBack Program: certified copy, sale ${s.code}`, body, [`Certified copy of the bill of sale for sale ${s.code}. Fingerprint (SHA-256) of the signed text:`, a.sha256]);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="bill-of-sale-${s.code}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}
