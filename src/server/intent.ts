import 'server-only';
import { intentRules, readIntent } from '@/integrations/llm/intent';
import { llmReady } from '@/integrations/llm/local';
import { rpc } from './db';

/** The intent job: each new lead with words is read once; the model only inside the day's allowance, else the rules. */
export async function runIntent(): Promise<{ read: number }> {
  const due = await rpc<Array<{ id: string; message: string }>>('intent_take', { p_limit: 10 });
  for (const l of due) {
    let it = intentRules(l.message);
    if (llmReady() && (await rpc<{ ok: boolean }>('ai_budget_take', { p_feature: 'intent' })).ok) {
      try {
        it = await readIntent(l.message, await rpc<string>('setting_text', { p_key: 'ai_model', p_default: 'claude-haiku-4-5' }));
        if (it.inTokens || it.outTokens) await rpc('ai_usage_add', { p_feature: 'intent', p_in: it.inTokens, p_out: it.outTokens, p_micro_cents: it.microCents });
      } catch { it = intentRules(l.message); }
    }
    await rpc('intent_set', { p: { id: l.id, readiness: it.readiness, deadline: it.deadline, devices: it.devices, summary: it.summary, source: it.source } });
  }
  return { read: due.length };
}
