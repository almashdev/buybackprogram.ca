import { shopPhotoResponse, smallShopPhotoResponse } from '@/server/shop';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A shop photo: anyone while its device is listed or reserved, staff always. Anything else is a 404. `?w=256`: the small copy for the phone widget.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (new URL(req.url).searchParams.get('w') === '256') return smallShopPhotoResponse(id);
  const staff = await getStaff();
  return shopPhotoResponse(id, staff?.id ?? null);
}
