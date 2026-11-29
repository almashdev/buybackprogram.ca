import type { SaleData } from '@/features/seller/SaleView';
import { billOfSalePdf } from '@/server/bill';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = /^[0-9a-f]{32,80}$/.test(token) ? await rpc<SaleData | null>('sale_public', { p_token: token }) : null;
  return s ? billOfSalePdf(s.id, s) : new Response('Not found', { status: 404 });
}
