import { shopPhotoResponse } from '@/server/shop';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A shop photo: anyone while its device is listed or reserved, staff always. Anything else is a 404.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  return shopPhotoResponse((await params).id, staff?.id ?? null);
}
