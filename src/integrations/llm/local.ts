import 'server-only';
import { ollamaChat } from '@almash/kit/chat';

// The one way this site asks a language model: the server's own model (REQ-732), reached at LLM_URL with the model named
// in LLM_MODEL. Nothing leaves the server and there is no outside AI account. The model is slow on a CPU, so the wait is
// long by default. Without both variables every caller falls back to its rules or FAQ text (llmReady is false).
export const llmReady = (): boolean => !!process.env.LLM_URL?.trim() && !!process.env.LLM_MODEL?.trim();
export interface Asked<T> { value: T; inTokens: number; outTokens: number; microCents: 0 }

/** One question with a JSON schema for the answer. Throws when the model is not set up or does not answer. */
export async function askLocal<T>(system: string, user: string, schema: Record<string, unknown>, maxTokens: number, timeoutMs = 300_000): Promise<Asked<T>> {
  if (!llmReady()) throw new Error('the local model is not set up');
  const r = await ollamaChat(process.env.LLM_URL!.trim(), process.env.LLM_MODEL!.trim(),
    { system: `${system}\nReply with JSON only, in the shape asked for.`, user, format: schema, maxTokens, temperature: 0.2 }, timeoutMs);
  if (!r.ok) throw new Error(r.message);
  return { value: JSON.parse(r.content) as T, inTokens: r.promptTokens, outTokens: r.outputTokens, microCents: 0 };
}

const TEXT = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } as const;
/** One question answered in plain text (wrapped in a one-field JSON object so the grammar holds the model to it). */
export async function askText(system: string, user: string, maxTokens: number, timeoutMs?: number): Promise<Asked<string>> {
  const a = await askLocal<{ text?: string }>(system, user, TEXT, maxTokens, timeoutMs);
  return { ...a, value: String(a.value.text ?? '').replace(/[\u2014\u2013]/g, ',').trim() };
}
