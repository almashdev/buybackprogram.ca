import 'server-only';
import { randomUUID } from 'node:crypto';
import { checkUpload, RULES } from '@almash/kit/security';
import { render } from '@almash/kit/guides';
import { driveGet, driveList, editPhoto, NotSetUp, readPhoto, renderVideo, scenePhoto } from '@/integrations/media';
import { syncAds, type AdRow } from '@/integrations/ads';
import { upsertLead, type CrmLead } from '@/integrations/crm';
import { rpc } from './db';
import { store } from './files';

// The media, marketing and upkeep jobs of release 4 part 4 and 5. Each takes a few queued rows, calls its adapter and
// records the result; a service that is not set up leaves the rows waiting (no attempt counted).
const msg = (e: unknown) => (e instanceof Error ? e.message : 'error').slice(0, 300);
const keyFor = (dir: 'edits' | 'marketing', type: string) => `${dir}/${randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;

export async function runPhotoEdits(): Promise<{ done: number }> {
  const due = await rpc<Array<{ id: string; kind: string; key: string; content_type: string }>>('photo_edit_take', { p_limit: 3 });
  let n = 0;
  for (const d of due) {
    try {
      const src = await store().get(d.key);
      if (!src) throw new Error('original not found');
      const out = await editPhoto(src.body, src.contentType, d.kind);
      const key = keyFor('edits', out.type);
      await store().put(key, out.bytes, out.type);
      await rpc('photo_edit_result', { p: { id: d.id, ok: true, key, content_type: out.type } }); n++;
    } catch (e) { if (e instanceof NotSetUp) return { done: n }; await rpc('photo_edit_result', { p: { id: d.id, ok: false, error: msg(e) } }); }
  }
  return { done: n };
}

export async function runMarketingPhotos(): Promise<{ done: number }> {
  const due = await rpc<Array<{ id: string; source: 'scene' | 'drive'; prompt: string | null; model: string | null; drive_file: string | null }>>('marketing_photo_take', { p_limit: 3 });
  let n = 0;
  for (const d of due) {
    try {
      let out: { bytes: Uint8Array; type: string };
      if (d.source === 'drive') {
        const f = await driveGet(d.drive_file ?? '');
        const c = checkUpload(f.bytes, RULES.photo);
        if (!c.ok) throw new Error(c.message);
        out = { bytes: f.bytes, type: c.contentType };
      } else out = await scenePhoto(d.prompt ?? '', d.model ?? 'phone');
      if (out.type !== 'image/png' && out.type !== 'image/jpeg') throw new Error('not a JPEG or PNG');
      const key = keyFor('marketing', out.type);
      await store().put(key, out.bytes, out.type);
      await rpc('marketing_photo_result', { p: { id: d.id, ok: true, key, content_type: out.type } }); n++;
    } catch (e) { if (e instanceof NotSetUp) return { done: n }; await rpc('marketing_photo_result', { p: { id: d.id, ok: false, error: msg(e) } }); }
  }
  return { done: n };
}

export async function runDriveImports(): Promise<{ added: number }> {
  const due = await rpc<Array<{ id: string; folder_id: string }>>('drive_import_take');
  let added = 0;
  for (const d of due) {
    try { added += (await rpc<{ added: number }>('drive_import_result', { p: { id: d.id, ok: true, files: await driveList(d.folder_id) } })).added; }
    catch (e) { if (e instanceof NotSetUp) return { added }; await rpc('drive_import_result', { p: { id: d.id, ok: false, error: msg(e) } }); }
  }
  return { added };
}

export async function runVideos(): Promise<{ done: number }> {
  const due = await rpc<Array<{ id: string; title: string; script: Array<{ s: number; text: string }>; seconds: number; cover_text: string }>>('video_take');
  let n = 0;
  for (const v of due) {
    try { await rpc('video_result', { p: { id: v.id, ok: true, url: await renderVideo(v) } }); n++; }
    catch (e) { if (e instanceof NotSetUp) return { done: n }; await rpc('video_result', { p: { id: v.id, ok: false, error: msg(e) } }); }
  }
  return { done: n };
}

export async function runVision(): Promise<{ read: number }> {
  const due = await rpc<Array<{ doc_id: string; kind: 'id' | 'device'; key: string; content_type: string }>>('vision_take', { p_limit: 5 });
  let n = 0;
  for (const d of due) {
    try {
      const f = await store().get(d.key);
      if (!f) throw new Error('photo not found');
      if (!/^image\/(jpeg|png|webp)$/.test(f.contentType)) { await rpc('vision_result', { p: { doc_id: d.doc_id, ok: true, fields: {} } }); continue; }
      await rpc('vision_result', { p: { doc_id: d.doc_id, ok: true, fields: await readPhoto(f.body, f.contentType, d.kind) } }); n++;
    } catch (e) { if (e instanceof NotSetUp) return { read: n }; await rpc('vision_result', { p: { doc_id: d.doc_id, ok: false, error: msg(e) } }); }
  }
  return { read: n };
}

/** Daily: campaigns to the ad accounts and today's spend back, then the rules (pause, cap, drafts). */
export async function runAds(): Promise<unknown> {
  const rows = await rpc<AdRow[]>('ads_sync_rows');
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  if (rows.length) { try { await rpc('ads_synced', { p: await syncAds(rows, day) }); } catch (e) { if (!(e instanceof NotSetUp)) throw e; } }
  return rpc('ads_tick');
}

export async function runCrm(): Promise<{ synced: number }> {
  const due = await rpc<Array<{ lead_id: string; external_id: string | null; hash: string; body: CrmLead }>>('crm_take', { p_limit: 20 });
  let n = 0;
  for (const d of due) {
    try { const id = await upsertLead(d.body, d.external_id); if (id === null) return { synced: n }; await rpc('crm_result', { p: { lead_id: d.lead_id, ok: true, external_id: id, hash: d.hash } }); n++; }
    catch (e) { await rpc('crm_result', { p: { lead_id: d.lead_id, ok: false, error: msg(e) } }); }
  }
  return { synced: n };
}

const aiModel = () => rpc<string>('setting_text', { p_key: 'ai_model', p_default: 'claude-haiku-4-5' });
async function withBudget<T extends { inTokens: number; outTokens: number; microCents: number }>(feature: string, run: (model: string) => Promise<T>): Promise<T | null> {
  if (process.env.LLM_PROVIDER !== 'anthropic' || !(await rpc<{ ok: boolean }>('ai_budget_take', { p_feature: feature })).ok) return null;
  const r = await run(await aiModel());
  if (r.inTokens || r.outTokens) await rpc('ai_usage_add', { p_feature: feature, p_in: r.inTokens, p_out: r.outTokens, p_micro_cents: r.microCents });
  return r;
}
/** Every 15 minutes: guide rewrites. Without the model a draft is marked with no new text, for Admin to reject. */
export async function runGuideRewrites(): Promise<{ written: number }> {
  const { rewriteGuide } = await import('@/integrations/llm/writing');
  const due = await rpc<Array<{ id: string; title: string; body_md: string; note: string | null }>>('guide_rewrite_take', { p_limit: 2 });
  for (const d of due) {
    const r = await withBudget('guides', (m) => rewriteGuide(d.title, d.body_md, d.note, m)).catch(() => null);
    if (!r && process.env.LLM_PROVIDER === 'anthropic') continue; // over the allowance or a failed call: next run
    await rpc('guide_rewrite_written', { p: { id: d.id, draft_md: r?.text ?? null, source: r?.text ? 'ai' : 'none' } });
  }
  return { written: due.length };
}
/** Every 15 minutes: French openings for models with an approved English one. */
export async function runFrIntros(): Promise<{ written: number }> {
  if (process.env.LLM_PROVIDER !== 'anthropic') return { written: 0 };
  const { frenchIntro } = await import('@/integrations/llm/writing');
  const due = await rpc<Array<{ model_id: string; name: string; intro: string }>>('fr_intro_take', { p_limit: 3 });
  let n = 0;
  for (const d of due) {
    const r = await withBudget('lang', (m) => frenchIntro(d.name, d.intro, m)).catch(() => null);
    if (r?.text && r.text.length >= 40) { await rpc('fr_intro_written', { p: { model_id: d.model_id, body: r.text } }); n++; }
  }
  return { written: n };
}
/** The approved draft as the page shows it, rendered by the same guide renderer as the seeded guides. */
export const guideHtml = (md: string) => render(md).html;
