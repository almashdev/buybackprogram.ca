import 'server-only';
import { env } from '@/lib/env';
import { rpc } from './db';
import { hubPost } from './hub';

// Texts about an open sale leave only through the hub's gateway on the shared line (this app holds no phone key and
// sets no caller ID). Each is signed with the sender's first name and never names the business. A text that cannot go
// falls back to email, and one that waited too long is dropped (release 5, app.texts_due and app.texts_result).
const g = globalThis as unknown as { __bbFakeTexts?: Array<{ to: string; body: string }> };
export const fakeTexts = () => (g.__bbFakeTexts ??= []);
export async function runTexts(): Promise<{ sent: number; failed: number }> {
  const due = await rpc<Array<{ id: string; to: string; body: string; staff_id: string | null; written_at: string }>>('texts_due', { p_limit: 20 });
  const out: Array<{ id: string; ok: boolean; error?: string; final?: boolean; paused?: boolean }> = [];
  for (const t of due) {
    try {
      if (env.raw('TEXT_PROVIDER') === 'fake') fakeTexts().push({ to: t.to, body: t.body });
      else {
        // the hub answers 200 with a reason when the line has no credits: that text did not go, so it falls back to email and the line is paused
        const a = await hubPost<{ data?: { refused?: string } }>('/internal/v1/comms/text', { from_number_id: env.raw('HUB_NUMBER_ID') || 'shared', to: t.to, body: t.body, idempotency_key: `buyback-text-${t.id}`, staff_id: t.staff_id, written_at: t.written_at, ...(t.staff_id ? { written_by: 'person' } : {}), category: 'transactional' });
        if (a.data?.refused) { out.push({ id: t.id, ok: false, error: a.data.refused, paused: true }); continue; }
      }
      out.push({ id: t.id, ok: true });
    } catch (e) { out.push({ id: t.id, ok: false, error: e instanceof Error ? e.message : 'error', final: /hub (400|403|409|422)/.test(String(e)) }); }
  }
  if (out.length) await rpc('texts_result', { p: out });
  return { sent: out.filter((o) => o.ok).length, failed: out.filter((o) => !o.ok).length };
}
