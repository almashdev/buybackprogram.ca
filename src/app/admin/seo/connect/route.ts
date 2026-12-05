import { randomBytes } from 'node:crypto';
import { gscConsentUrl } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
const STATE = 'bb_gsc_state';
// An Admin starts Google's consent screen. The state value is kept in a short-lived cookie and checked on the way back.
export async function POST() {
  const me = await getStaff();
  const state = randomBytes(24).toString('base64url');
  const url = me?.role === 'admin' ? gscConsentUrl(gscConfig(), state) : null;
  if (!url) return new Response(null, { status: 303, headers: { location: '/admin/seo?gsc=failed', 'cache-control': 'no-store' } });
  return new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', 'set-cookie': `${STATE}=${state}; Path=/admin/seo; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
