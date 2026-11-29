import 'server-only';
import { checkImei, providerOn } from '@/integrations/imei';
import { rpc } from './db';

/** The minute job: send each recorded IMEI waiting for its check to the provider and record the answer. */
export async function runImeiChecks(): Promise<void> {
  if (!providerOn()) return;
  const due = await rpc<Array<{ id: string; imei: string }>>('imei_auto_take', { p_limit: 20 });
  for (const d of due) { const r = await checkImei(d.imei); await rpc('imei_auto_result', { p: { id: d.id, result: r.result, note: r.note } }); }
}
