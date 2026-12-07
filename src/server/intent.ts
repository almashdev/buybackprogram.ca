import 'server-only';
import { intentRules } from '@/integrations/llm/intent';
import { rpc } from './db';

/** The intent job: each new lead with words is read once by plain rules (REQ-086). */
export async function runIntent(): Promise<{ read: number }> {
  const due = await rpc<Array<{ id: string; message: string }>>('intent_take', { p_limit: 10 });
  for (const l of due) {
    const it = intentRules(l.message);
    await rpc('intent_set', { p: { id: l.id, readiness: it.readiness, deadline: it.deadline, devices: it.devices, summary: it.summary, source: it.source } });
  }
  return { read: due.length };
}
