import { BODY_LIMITS, readCall } from '@/features/mobile/modules/files-upload';
import { pagePhoto } from '@/features/mobile/modules/staff-page';

// A new photo for a person's own page, from the app. Its own route because a photo is larger than the module route's body limit.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const c = await readCall(req, BODY_LIMITS.photo, '/staff/my-page/photo');
  return c instanceof Response ? c : pagePhoto(c.staffId, c.body, c.headers);
}
