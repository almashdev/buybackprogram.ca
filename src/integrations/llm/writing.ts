import 'server-only';

// Writing jobs for the model: a plainer guide section, and a model page opening in French. Both only with
// LLM_PROVIDER=anthropic and a key; otherwise there is no draft (the guide stays as it is, the French page uses its
// template sentences). Admin approves every result before it is shown.
export interface Written { text: string | null; inTokens: number; outTokens: number; microCents: number }
async function ask(model: string, system: string, user: string, maxTokens: number): Promise<Written> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (process.env.LLM_PROVIDER !== 'anthropic' || !key) return { text: null, inTokens: 0, outTokens: 0, microCents: 0 };
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(45_000), headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) });
  if (!r.ok) throw new Error(`llm ${r.status}`);
  const j = (await r.json()) as { content?: Array<{ text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
  const inT = j.usage?.input_tokens ?? 0, outT = j.usage?.output_tokens ?? 0;
  const text = (j.content ?? []).map((c) => c.text ?? '').join('').replace(/[\u2014\u2013]/g, ',').trim();
  return { text: text || null, inTokens: inT, outTokens: outT, microCents: inT * 100 + outT * 500 };
}
export const rewriteGuide = (title: string, md: string, note: string | null, model: string) => ask(model,
  'You edit a staff user guide for a Canadian business that buys used devices. Rewrite the section in plain words and short sentences, positive wording, keeping every fact, step, button label, number and link exactly. Keep the markdown structure. Never use a long dash. Answer with the markdown only.',
  `Section: ${title}\n${note ? `Request: ${note}\n` : ''}\n${md.slice(0, 20000)}`, 4000);
export const frenchIntro = (name: string, intro: string, model: string) => ask(model,
  'Translate into Canadian French for a page of a business that buys used devices. Keep every price and number exactly as written, keep the model name in English, plain and positive. Never use a long dash. Answer with the translation only.',
  `${name}\n${intro}`, 400);
