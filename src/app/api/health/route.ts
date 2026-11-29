import { checkSchema } from '@almash/kit/platform';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// 200 when the database answers and is at the schema this build was made for; 503 otherwise. No secrets, no detail.
export async function GET() {
  let db: { db_schema: number; tick_age_s: number | null } | null = null;
  try { db = await rpc('health_public'); } catch { db = null; }
  const schema = checkSchema(Number(SCHEMA_MARKER), db?.db_schema ?? null);
  const ok = db !== null && (schema.ok || (!schema.ok && schema.reason === 'ahead'));
  return Response.json({ ok, biz: 'buyback', version: process.env.APP_VERSION ?? 'dev', schema: SCHEMA_MARKER, db_schema: db ? String(db.db_schema).padStart(4, '0') : null, database: db !== null,
    schema_state: schema.ok ? 'match' : schema.reason, tick_age_s: db?.tick_age_s ?? null }, { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
