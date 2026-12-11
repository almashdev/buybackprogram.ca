import 'server-only';

// Server-side settings from the environment (/opt/almash/env/buyback.env on the server). Names only in .env.example.
const e = (k: string): string => (process.env[k] ?? '').trim();
export const env = {
  get databaseUrl() { return e('DATABASE_URL'); },
  get appUrl() { return (e('NEXT_PUBLIC_APP_URL') || 'https://buybackprogram.ca').replace(/\/$/, ''); },
  /** Apple Wallet pass (the five values come from the Apple Developer account; owner steps in docs/apps/publish.md). */
  get wallet() { return { cert: e('WALLET_PASS_CERT'), key: e('WALLET_PASS_KEY'), wwdr: e('WALLET_WWDR_CERT'), passTypeId: e('WALLET_PASS_TYPE_ID'), teamId: e('WALLET_TEAM_ID') }; },
  get appEnv() { return e('APP_ENV') || 'production'; },
  get sessionSecret() { return e('SESSION_SECRET'); },
  get hubInternalUrl() { return e('HUB_INTERNAL_URL'); },
  get hubPublicUrl() { return e('HUB_PUBLIC_URL') || 'https://hub.almash.ca'; },
  get hubIssuer() { return e('HUB_ISSUER') || 'https://hub.almash.ca'; },
  /** Keys the hub signs its calls to us with (current and next during a rotation). */
  get internalKeys(): Record<string, string | undefined> {
    const out: Record<string, string | undefined> = {};
    if (e('INTERNAL_KEY_ID')) out[e('INTERNAL_KEY_ID')] = e('INTERNAL_KEY_SECRET') || undefined;
    if (e('INTERNAL_KEY_ID_NEXT')) out[e('INTERNAL_KEY_ID_NEXT')] = e('INTERNAL_KEY_SECRET_NEXT') || undefined;
    return out;
  },
  /** The key we sign our calls to the hub with. */
  get hubKey() { return { id: e('HUB_KEY_ID'), secret: e('HUB_KEY_SECRET') }; },
  /** Signs the 5 minute money-out token the phone app asks for (POST /api/m/v1/staff/elevate). 32 or more characters; unset: money out stays off in the app. */
  get mobileElevateSecret() { return e('MOBILE_ELEVATE_SECRET'); },
  get tickSecret() { return e('TICK_SECRET'); },
  get visitorSalt() { return e('VISITOR_SALT') || 'dev-salt'; },
  get turnstileSecret() { return e('TURNSTILE_SECRET'); },
  get unsubscribeSecret() { return e('UNSUBSCRIBE_SECRET') || e('SESSION_SECRET'); },
  get breakGlass() { return e('BREAK_GLASS') === 'on'; },
  get emailFake() { return e('EMAIL_PROVIDER') === 'fake'; },
  raw: e
};
export const SLUG = 'buyback';
export const ROLES = ['admin', 'sales', 'intake', 'finance'] as const;
export type Role = (typeof ROLES)[number];
