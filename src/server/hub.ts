import 'server-only';
import { signRequest } from '@almash/kit/internal';
import { HubKeys } from '@almash/kit/sso';
import { env } from '@/lib/env';

// The hub's public keys, fetched only from the fixed internal address. Unset in a local build: every check fails closed.
const g = globalThis as unknown as { __bbHubKeys?: HubKeys };
export const hubKeys = (): HubKeys => (g.__bbHubKeys ??= new HubKeys(env.hubInternalUrl || 'http://hub.invalid'));

/** A signed call to the hub on the private network (sign-in exchange, session check, texts). Throws when unreachable. */
export async function hubPost<T = unknown>(path: string, body: unknown): Promise<T> {
  const k = env.hubKey;
  if (!env.hubInternalUrl || !k.id || !k.secret) throw new Error('hub not configured');
  const raw = JSON.stringify(body);
  const r = await fetch(env.hubInternalUrl.replace(/\/$/, '') + path, { method: 'POST', body: raw, signal: AbortSignal.timeout(5000),
    headers: { 'content-type': 'application/json', ...signRequest({ keyId: k.id, secret: k.secret, method: 'POST', pathAndQuery: path, body: raw }) } });
  if (!r.ok) throw new Error(`hub ${r.status}`);
  return (await r.json()) as T;
}
