import { appPathOf } from '@/lib/native/shell';
import { env } from '@/lib/env';
import { getSeller } from '@/server/seller';
import { readSession } from '@/server/staff';

// Where the store app opens (apps/buyback/capacitor.config.ts opens https://buybackprogram.ca/app): a signed-in seller
// goes to their account, Intake staff to the intake bench, other staff to the staff portal, anyone else to the home
// page. `?to=` (a path of this site only) opens a tapped alert's page. One app for every role.
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  const to = appPathOf(new URL(req.url).searchParams.get('to'));
  let where = to && to !== '/app' && !to.startsWith('/app?') ? to : null;
  if (!where) {
    const seller = await getSeller().catch(() => null);
    const staff = seller ? null : await readSession().catch(() => null);
    where = seller ? '/account' : staff ? staff.suspended ? '/staff-restore' : (staff.role === 'intake' ? '/staff/intake' : '/staff') : '/';
  }
  return new Response(null, { status: 303, headers: { location: `${env.appUrl}${where}`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
