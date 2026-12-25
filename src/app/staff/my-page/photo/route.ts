import { getStaff } from '@/server/staff';
import { myPhoto } from '@/server/staff-pages';

export const dynamic = 'force-dynamic';
// The person's own photo in the editor, before the page is live too.
export async function GET() {
  const s = await getStaff(), none = () => new Response('Not found', { status: 404 });
  return s && !s.suspended ? myPhoto(s.id).catch(none) : none();
}
