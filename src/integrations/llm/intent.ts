import 'server-only';

// Reading how ready a lead is from what they wrote. LLM_PROVIDER=anthropic with ANTHROPIC_API_KEY asks the model for
// four fields; otherwise (CI, local, no key) plain rules read the same four. Never a price, never a name.
import { intentRules, type Intent } from '@/lib/intent-rules';
export { intentRules, type Intent };

export async function readIntent(message: string, model: string): Promise<Intent> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (process.env.LLM_PROVIDER !== 'anthropic' || !key) return intentRules(message);
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(15_000), headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 120, system: 'Read a message sent to a business that buys used phones, tablets and laptops. Reply with JSON only: {"readiness":"ready|comparing|question|unclear","deadline":true|false,"devices":number,"summary":"under 12 words, no names, no prices"}.',
      messages: [{ role: 'user', content: message.slice(0, 1500) }] }) });
  if (!r.ok) throw new Error(`llm ${r.status}`);
  const j = (await r.json()) as { content?: Array<{ text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
  const inT = j.usage?.input_tokens ?? 0, outT = j.usage?.output_tokens ?? 0;
  try {
    const o = JSON.parse(/\{[\s\S]*\}/.exec((j.content ?? []).map((c) => c.text ?? '').join(''))?.[0] ?? '') as Partial<Intent>;
    return { readiness: (['ready', 'comparing', 'question', 'unclear'] as const).includes(o.readiness as Intent['readiness']) ? (o.readiness as Intent['readiness']) : 'unclear', deadline: o.deadline === true,
      devices: Math.max(1, Math.min(Number(o.devices) || 1, 10000)), summary: String(o.summary ?? '').slice(0, 120), source: 'ai', inTokens: inT, outTokens: outT, microCents: inT * 100 + outT * 500 };
  } catch { return { ...intentRules(message), inTokens: inT, outTokens: outT, microCents: inT * 100 + outT * 500 }; }
}
