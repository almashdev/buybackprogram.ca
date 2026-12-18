import 'server-only';
import { aiAvailable, aiChat } from '@almash/kit/ai';
import { aiSpend } from '@/server/ai-spend';

// The one way this site asks a language model (REQ-086): the kit's AI adapter, the paid API first (AI_API_KEY with
// CLOUDFLARE_ACCOUNT_ID, or AI_API_BASE), the server's own model only while LLM_URL is still set. Plain code comes first: the
// chat, the lead intent and the FAQ never call it. What stays here is writing and the staff assistant. Without any model every
// caller falls back to its rules or guide text (llmReady is false).
export const llmReady = (): boolean => aiAvailable(process.env);
export interface Asked<T> { value: T; inTokens: number; outTokens: number; microCents: 0 }

/** One question with a JSON schema for the answer. Throws when no model is set up or it does not answer. */
export async function askLocal<T>(system: string, user: string, schema: Record<string, unknown>, maxTokens: number, timeoutMs = 300_000): Promise<Asked<T>> {
  if (!llmReady()) throw new Error('no AI is set up');
  const r = await aiChat(process.env, { system: `${system}\nReply with JSON only, in the shape asked for.`, user, format: schema, maxTokens, temperature: 0.2 }, { timeoutMs, purpose: 'staff_assistant', spend: aiSpend });
  if (!r.ok) throw new Error(r.message);
  return { value: JSON.parse(r.content) as T, inTokens: r.promptTokens, outTokens: r.outputTokens, microCents: 0 };
}

const TEXT = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } as const;
/** One question answered in plain text (wrapped in a one-field JSON object so the answer stays one shape). */
export async function askText(system: string, user: string, maxTokens: number, timeoutMs?: number): Promise<Asked<string>> {
  const a = await askLocal<{ text?: string }>(system, user, TEXT, maxTokens, timeoutMs);
  return { ...a, value: String(a.value.text ?? '').replace(/[\u2014\u2013]/g, ',').trim() };
}
