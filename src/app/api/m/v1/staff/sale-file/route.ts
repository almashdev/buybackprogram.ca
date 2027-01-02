import { BODY_LIMITS, readCall, receiptFile, saleFile } from '@/features/mobile/modules/files-upload';

// Staff add an inspection photo or a label to a sale, or the receipt of an expense, from the app. Its own route because a photo is far larger than the module route's body limit.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const c = await readCall(req, BODY_LIMITS.photo, '/staff/sale-file');
  return c instanceof Response ? c : c.body.kind === 'receipt' ? receiptFile(c.staffId, c.body, c.headers) : saleFile(c.staffId, c.body, c.headers);
}
