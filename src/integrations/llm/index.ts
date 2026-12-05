import 'server-only';

// The chat answer. With the server's own model set up (LLM_URL and LLM_MODEL, local.ts) the model words it from the FAQ;
// otherwise (CI, local) the fake answers only from the FAQ given, and never calls out.
export interface LlmReply { text: string; inTokens: number; outTokens: number; microCents: number }
import { fakeAnswer, type Faq } from './fake';
import { askText, llmReady } from './local';
export type { Faq };

const SYSTEM = (facts: Record<string, unknown>, faq: Faq[]) => [
  'You answer visitors in the website chat of a business that buys used phones, tablets and laptops in Canada.',
  'Answer only from the FAQ and facts below, in two or three short plain sentences. Never write a price, a dollar amount or a number of dollars.',
  'Never name another company. If the FAQ and facts do not answer the question, reply exactly NO_ANSWER.',
  `Facts: ${JSON.stringify(facts)}`, `FAQ: ${JSON.stringify(faq)}`].join('\n');

export async function answerFromFaq(question: string, faq: Faq[], facts: Record<string, unknown>, _model?: string): Promise<LlmReply> {
  if (!llmReady()) return { text: fakeAnswer(question, faq), inTokens: 0, outTokens: 0, microCents: 0 };
  const a = await askText(SYSTEM(facts, faq), question.slice(0, 1000), 300);
  return { text: a.value, inTokens: a.inTokens, outTokens: a.outTokens, microCents: 0 };
}
