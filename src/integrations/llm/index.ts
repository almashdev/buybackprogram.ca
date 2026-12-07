import 'server-only';

// The chat answer (REQ-086): plain code picks the FAQ entry (fake.ts); no model is asked.
export interface LlmReply { text: string; inTokens: number; outTokens: number; microCents: number }
import { fakeAnswer, type Faq } from './fake';
export type { Faq };

export async function answerFromFaq(question: string, faq: Faq[], _facts: Record<string, unknown>, _model?: string): Promise<LlmReply> {
  // REQ-086: plain code answers from the FAQ; no model is asked, so the chat never waits and never invents.
  return { text: fakeAnswer(question, faq), inTokens: 0, outTokens: 0, microCents: 0 };
}
