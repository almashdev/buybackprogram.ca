import 'server-only';
import { metaSend, type Channel } from '@/integrations/meta';
import { rpc } from './db';

/** Answers waiting to go back through Messenger, Instagram or WhatsApp (minute tick, and right after a message in). */
export async function runMeta(): Promise<{ sent: number }> {
  const due = await rpc<Array<{ id: string; channel: Channel; to: string; body: string }>>('meta_due', { p_limit: 20 });
  const out: Array<{ id: string; ok: boolean; error?: string; final?: boolean }> = [];
  for (const m of due) {
    try { await metaSend(m.channel, m.to, m.body); out.push({ id: m.id, ok: true }); }
    catch (e) { const msg = e instanceof Error ? e.message : 'error'; out.push({ id: m.id, ok: false, error: msg, final: msg.endsWith('final') }); }
  }
  if (out.length) await rpc('meta_result', { p: out });
  return { sent: out.filter((o) => o.ok).length };
}
