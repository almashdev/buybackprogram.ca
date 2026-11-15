import 'server-only';

// Page openings for the writing queue. With LLM_PROVIDER=anthropic and a key, the model writes two sentences from our
// own figures only; otherwise the opening is put together from the same figures (never invented). Admin approves both.
export interface Facts { name: string; type: string; top: string; low: string; storages: number; payout: string; methods: string; valid_days: number }
export function draftFromFacts(f: Facts): string {
  return `We pay ${f.low} to ${f.top} for a used ${f.name} today, by storage and condition, from the same price table our estimator uses. Your quote is held for ${f.valid_days} days, the prepaid label is free, and you are paid by ${f.methods} ${f.payout}.`.slice(0, 700);
}
export async function draftOpening(f: Facts, model: string): Promise<{ text: string; source: 'ai' | 'facts'; inTokens: number; outTokens: number; microCents: number }> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (process.env.LLM_PROVIDER !== 'anthropic' || !key) return { text: draftFromFacts(f), source: 'facts', inTokens: 0, outTokens: 0, microCents: 0 };
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 220, system: 'Write the opening paragraph of a page for a Canadian business that buys used devices. Two or three short, plain, positive sentences. Use only the facts given, with the prices exactly as written. Never name another company. Never use a long dash. No headings.',
      messages: [{ role: 'user', content: JSON.stringify(f) }] }) });
  if (!r.ok) throw new Error(`llm ${r.status}`);
  const j = (await r.json()) as { content?: Array<{ text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
  const inT = j.usage?.input_tokens ?? 0, outT = j.usage?.output_tokens ?? 0;
  const text = (j.content ?? []).map((c) => c.text ?? '').join('').replace(/[\u2014\u2013]/g, ',').trim();
  return { text: text.length >= 40 ? text.slice(0, 700) : draftFromFacts(f), source: text.length >= 40 ? 'ai' : 'facts', inTokens: inT, outTokens: outT, microCents: inT * 100 + outT * 500 };
}
