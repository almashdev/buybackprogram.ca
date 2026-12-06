import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { salePass, walletReady } from '@/server/wallet';

// An accepted sale as an Apple Wallet pass, for the seller who owns it. 404 until the Apple certificate is set up, for
// another seller's sale, and for a sale that is only an offer or is already closed.
export const dynamic = 'force-dynamic';
const LABEL: Record<string, string> = { accepted: 'Accepted', label_sent: 'Label on its way', dropoff_booked: 'Drop-off booked', received: 'Received', inspected: 'Inspected', final_offer_sent: 'Final offer sent', final_offer_accepted: 'Final offer accepted', paid_out: 'Paid' };
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (!walletReady() || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const me = await requireSeller(`/account/sales/${id}`);
  const s = await rpc<{ code: string; title: string; status: string; dropoff_at: string | null } | null>('seller_sale', { p_seller: me.id, p_id: id }).catch(() => null);
  if (!s || !LABEL[s.status]) return new Response('Not found', { status: 404 });
  const pass = await salePass(s, LABEL[s.status]!, `${new URL(req.url).origin}/account/sales/${id}`);
  return new Response(Buffer.from(pass), { headers: { 'content-type': 'application/vnd.apple.pkpass', 'content-disposition': `attachment; filename="${s.code}.pkpass"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
