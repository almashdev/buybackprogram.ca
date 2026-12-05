import 'server-only';

// Page openings for the writing queue. With the server's own model set up (local.ts), the model writes two sentences from our
// own figures only; otherwise the opening is put together from the same figures (never invented). Admin approves both.
import { askText, llmReady } from './local';
export interface Facts { name: string; type: string; top: string; low: string; storages: number; payout: string; methods: string; valid_days: number }
export function draftFromFacts(f: Facts): string {
  return `We pay ${f.low} to ${f.top} for a used ${f.name} today, by storage and condition, from the same price table our estimator uses. Your quote is held for ${f.valid_days} days, the prepaid label is free, and you are paid by ${f.methods} ${f.payout}.`.slice(0, 700);
}
export async function draftOpening(f: Facts, _model?: string): Promise<{ text: string; source: 'ai' | 'facts'; inTokens: number; outTokens: number; microCents: number }> {
  if (!llmReady()) return { text: draftFromFacts(f), source: 'facts', inTokens: 0, outTokens: 0, microCents: 0 };
  const a = await askText('Write the opening paragraph of a page for a Canadian business that buys used devices. Two or three short, plain, positive sentences. Use only the facts given, with the prices exactly as written. Never name another company. Never use a long dash. No headings.', JSON.stringify(f), 220);
  const ok = a.value.length >= 40;
  return { text: ok ? a.value.slice(0, 700) : draftFromFacts(f), source: ok ? 'ai' : 'facts', inTokens: a.inTokens, outTokens: a.outTokens, microCents: 0 };
}
