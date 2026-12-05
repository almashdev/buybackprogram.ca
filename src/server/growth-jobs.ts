import 'server-only';
import { profileReviews } from '@/integrations/google/reviews';
import { pagePost } from '@/integrations/meta';
import { rpc } from './db';

/** Daily: reviews from the business profile, as written. */
export async function runOutsideReviews(): Promise<{ new: number }> {
  const rows = await profileReviews();
  return rows.length ? rpc<{ new: number }>('outside_reviews_sync', { p: rows }) : { new: 0 };
}
/** Every 5 minutes: the next social post that is due, inside the daily limit. */
export async function runSocial(): Promise<{ posted: number }> {
  const due = await rpc<Array<{ id: string; body: string; link: string | null; image_url: string | null; video_url: string | null; channels: string[] }>>('social_due');
  for (const p of due) {
    try { await rpc('social_result', { p: { id: p.id, ok: true, result: await pagePost(p) } }); }
    catch (e) { await rpc('social_result', { p: { id: p.id, ok: false, error: e instanceof Error ? e.message : 'error' } }); }
  }
  return { posted: due.length };
}

/** Every 15 minutes: openings for the writing queue (the model inside the allowance as feature "seo", else facts). */
export async function runSeoDrafts(): Promise<{ written: number }> {
  const { draftOpening, draftFromFacts } = await import('@/integrations/llm/seo-draft');
  const due = await rpc<Array<{ id: string; facts: Parameters<typeof draftFromFacts>[0] }>>('seo_draft_take', { p_limit: 5 });
  for (const d of due) {
    let text = draftFromFacts(d.facts), source: 'ai' | 'facts' = 'facts';
    if ((await import('@/integrations/llm/local')).llmReady() && (await rpc<{ ok: boolean }>('ai_budget_take', { p_feature: 'seo' })).ok) {
      try {
        const a = await draftOpening(d.facts, await rpc<string>('setting_text', { p_key: 'ai_model', p_default: 'claude-haiku-4-5' }));
        if (a.inTokens || a.outTokens) await rpc('ai_usage_add', { p_feature: 'seo', p_in: a.inTokens, p_out: a.outTokens, p_micro_cents: a.microCents });
        text = a.text; source = a.source;
      } catch { /* the facts version stands */ }
    }
    await rpc('seo_draft_written', { p: { id: d.id, body: text, source } });
  }
  return { written: due.length };
}
