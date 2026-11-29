import 'server-only';

// The language model adapter. LLM_PROVIDER=anthropic with ANTHROPIC_API_KEY on the server calls the Messages API;
// anything else (the default, CI and local) is the fake, which never calls out and answers only from the FAQ given.
export interface LlmReply { text: string; inTokens: number; outTokens: number; microCents: number }
import { fakeAnswer, type Faq } from './fake';
export type { Faq };

const SYSTEM = (facts: Record<string, unknown>, faq: Faq[]) => [
  'You answer visitors in the website chat of a business that buys used phones, tablets and laptops in Canada.',
  'Answer only from the FAQ and facts below, in two or three short plain sentences. Never write a price, a dollar amount or a number of dollars.',
  'Never name another company. If the FAQ and facts do not answer the question, reply exactly NO_ANSWER.',
  `Facts: ${JSON.stringify(facts)}`, `FAQ: ${JSON.stringify(faq)}`].join('\n');

export async function answerFromFaq(question: string, faq: Faq[], facts: Record<string, unknown>, model: string): Promise<LlmReply> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (process.env.LLM_PROVIDER !== 'anthropic' || !key) return { text: fakeAnswer(question, faq), inTokens: 0, outTokens: 0, microCents: 0 };
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 300, system: SYSTEM(facts, faq), messages: [{ role: 'user', content: question.slice(0, 1000) }] }) });
  if (!r.ok) throw new Error(`llm ${r.status}`);
  const j = (await r.json()) as { content?: Array<{ type: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
  const inT = j.usage?.input_tokens ?? 0, outT = j.usage?.output_tokens ?? 0;
  // cost in millionths of a cent: about $1 per million input tokens and $5 per million output tokens (kept on the high side)
  return { text: (j.content ?? []).map((c) => c.text ?? '').join('').trim(), inTokens: inT, outTokens: outT, microCents: inT * 100 + outT * 500 };
}
