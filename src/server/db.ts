import 'server-only';
import postgres from 'postgres';
import { cache } from 'react';
import { createDoor, createRepo, sharedRead, type DoorCall, type Repo, type SqlClient } from '@almash/kit/db';
import type { AppFunction } from '@/lib/db/types';
import { env } from '@/lib/env';

// The one database client. The web role reaches the database only through app.* functions (service_role grants).
type Pg = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __bbPg?: Pg };
function pg(): Pg {
  if (!env.databaseUrl) throw new Error('DATABASE_URL is not set');
  g.__bbPg ??= postgres(env.databaseUrl, { max: 8, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => undefined });
  return g.__bbPg;
}
const client: SqlClient = {
  async query<T>(text: string, params: readonly unknown[] = []) {
    // The kit sends a jsonb argument as JSON text with a ::jsonb cast. This driver encodes jsonb parameters itself, so
    // the text is parsed back here; otherwise the database would receive a JSON string instead of the object.
    const args = params.map((v, i) => (typeof v === 'string' && text.includes(`$${i + 1}::jsonb`) ? (JSON.parse(v) as unknown) : v));
    return (await pg().unsafe(text, args as never[])) as unknown as T[];
  }
};
export const repo: Repo = createRepo(client, { schema: 'app' });

/** Call app.<fn> with named arguments and return its single value. */
export const rpc = <T = unknown>(fn: AppFunction, args: Record<string, unknown> = {}): Promise<T> => repo.rpc<T>(fn, args);

/** A site-wide public read: one call per instance per 5 minutes, the last good answer for a day when the database errors. */
export const publicRead = <T>(key: string, load: () => Promise<T>): Promise<T> => sharedRead<T>(key, load);

const doorFn = createDoor(repo, { cache: cache as never });
export const door = <T = Record<string, unknown>>(user: { id: string; aal: 'aal1' | 'aal2' | null }, call: DoorCall, name: string, params: Record<string, unknown> = {}): Promise<T> => doorFn<T>(user, call, name, params);
