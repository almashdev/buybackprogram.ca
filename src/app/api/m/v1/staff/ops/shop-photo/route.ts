import { BODY_LIMITS, readCall, shopPhoto } from '@/features/mobile/modules/files-upload';

// Staff add or remove a Shop photo from the app. Its own route because a photo is far larger than the module route's body limit.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const c = await readCall(req, BODY_LIMITS.photo, '/staff/ops/shop-photo');
  return c instanceof Response ? c : shopPhoto(c.staffId, c.body, c.headers);
}
