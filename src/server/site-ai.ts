import 'server-only';
import { siteAiOf } from '@almash/kit/ai';
import type { BrandChat } from '@almash/kit/chat';
import { sharedRead } from '@almash/kit/db';
import { aiSpend } from './ai-spend';
import { rpc } from './db';

/** What our team tells sellers, for the website's assistant (0192). Without it the assistant still has its own facts. */
export const siteKnown = (): Promise<BrandChat['known']> => sharedRead('site_knowledge', () => rpc<NonNullable<BrandChat['known']>>('site_knowledge')).catch(() => undefined);

// The website's AI (REQ-142): the second step of every automatic answer, after the site's own code and before the agents and a person. It says only
// what our facts say; the database checks its words (app.site_words_error). Null when no model is set.
// Admin's switch for the AI and its amount for the day hold here too (app.ai_budget_take).
export async function siteAi() {
  const ai = siteAiOf(process.env, (body) => rpc<string | null>('site_words_error', { p_body: body }), aiSpend);
  return ai && (await rpc<{ ok: boolean }>('ai_budget_take', { p_feature: 'chat' })).ok ? ai : null;
}
