import 'server-only';
import { cache } from 'react';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@almash/kit/blog';
import { rpc } from './db';
import { llmReady } from '@/integrations/llm/local';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0076).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await rpc<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await rpc<Row | null>('note_get', { p_slug: slug }); return r ? toPost(r) : null; },
  async save(p) {
    await rpc('note_save', { p: { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source } });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false, lastWrite: string | undefined; // the write runs behind the tick, so its result shows with the next run
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean; note?: string }> {
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!llmReady() || running) return { seeded, writing: running };
  if (await rpc<boolean>('ai_resting', { p_item: 'notes' })) return { seeded, writing: false, note: 'Writing failed three times, so it rests for 30 days' };
  running = true; const note = lastWrite;
  void (async () => {
    try {
      const { write } = await blogTick({ cfg: NOTES, store: notesStore, seeds: {}, ask: aiAsk(process.env) });
      if (write.done === 'waiting') return;
      const failed = write.done !== 'published';
      lastWrite = failed ? `The last write failed: ${write.message ?? ('problems' in write ? write.problems.join(', ') : '')}`.slice(0, 200) : undefined;
      await rpc('ai_tried', { p_item: 'notes', p_ok: !failed });
    } catch (e) { lastWrite = `The last write failed: ${e instanceof Error ? e.name : 'error'}`; }
    finally { running = false; }
  })();
  return { seeded, writing: true, note };
}
