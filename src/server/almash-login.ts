import 'server-only';
import { customerLoginRoutes } from '@almash/kit/customer-login';
import { env, SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { openSellerSession } from '@/server/seller';

// One Almash login for sellers (REQ-114). The hub proves the email address; app.seller_almash decides which account it opens.
const main = new URL(env.appUrl).host;
export type AlmashSeller = { ok: true; id: string } | { ok: false; reason: 'no_account' | 'closed' | 'switched_off' };
export const sellerOfAlmash = (email: string) => rpc<AlmashSeller>('seller_almash', { p_email: email });
export const almash = customerLoginRoutes({
  slug: SLUG,
  env: { hubPublicUrl: env.hubPublicUrl, hubInternalUrl: env.hubInternalUrl, hubIssuer: env.hubIssuer, keyId: env.hubKey.id, keySecret: env.hubKey.secret },
  jti: { remember: (id, expires) => rpc<boolean>('sso_jti_remember', { p_jti: id, p_expires: expires.toISOString() }) },
  hosts: [main, `www.${main}`],
  signInPath: '/account/sign-in',
  openCustomerSession: async ({ email }, req) => {
    const r = await sellerOfAlmash(email);
    if (!r.ok) return r;
    await openSellerSession(r.id, req.headers.get('user-agent') ?? '');
    return { ok: true, setCookies: [] };
  }
});
/** The button shows only where the hub can be reached. */
export const almashReady = () => !!(env.hubInternalUrl && env.hubKey.id && env.hubKey.secret);
