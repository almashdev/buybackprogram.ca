import 'server-only';
import { airwallexPayoutsApi, runAirwallexPayouts, type AirwallexPayoutsApi, type PaymentsDb } from '@almash/kit/payments';
import { decryptField, fieldKeysFromEnv } from '@almash/kit/security';
import type { AppFunction } from '@/lib/db/types';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

/** Seller payouts by direct deposit through Airwallex (Almash REQ-088, migration 0077), only with the Airwallex keys. A payout
 *  goes only once Finance or an Admin put it on Airwallex for the seller's verified bank account; the database records it as
 *  sent (seller email, ledger) when Airwallex says it is paid. Every other payout stays on the hand path. */
const db: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as AppFunction, args ?? {}) };
const g = globalThis as unknown as { __bbPayouts?: AirwallexPayoutsApi | null };
function api(): AirwallexPayoutsApi | null {
  if (g.__bbPayouts === undefined) {
    const id = env.raw('AIRWALLEX_CLIENT_ID'), key = env.raw('AIRWALLEX_API_KEY');
    g.__bbPayouts = id && key ? airwallexPayoutsApi({ clientId: id, apiKey: key, env: env.raw('AIRWALLEX_ENV') === 'demo' ? 'demo' : 'prod' }) : null;
  }
  return g.__bbPayouts;
}
export async function sendAirwallexPayouts(): Promise<void> {
  const a = api();
  try {
    // no key: nothing can be sent, so the switch goes off (direct deposit is no longer offered) and payouts stay on the hand path
    if (!a) await rpc('payout_awx_no_key');
    else await runAirwallexPayouts(a, db, { decrypt: (stored) => decryptField(stored, fieldKeysFromEnv(process.env)) });
  } finally {
    // always: a payout that will not move by itself is a To do for the Admins (0096)
    await rpc('payout_awx_watch');
  }
}
