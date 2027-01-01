import { NextResponse } from 'next/server';
import { shopPath, shopPick } from '@/server/shop';

export const dynamic = 'force-dynamic';
/** Buy by kind (REQ-053): to the page of the device we pick right now, or to the shop when that kind has just sold out. The address is
 *  relative: behind the proxy the server does not know its own name. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }): Promise<Response> {
  const { kind } = await params, item = await shopPick(kind).catch(() => null);
  return new NextResponse(null, { status: 307, headers: { location: item ? `${shopPath(item.number)}?pick=${item.kind}` : '/shop', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
