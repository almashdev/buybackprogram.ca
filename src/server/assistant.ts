'use server';
import { askText, llmReady } from '@/integrations/llm/local';
import { rpc } from './db';
import { ask, requireStaff } from './staff';

// The staff assistant: answers "how do I" questions from the guides for the person's role, and "how many" questions
// from today's counts. With the server's own model set up (LLM_URL, LLM_MODEL) it words the answer from those excerpts, inside the day's
// allowance (feature "assistant"); otherwise it shows the best matching guide section. It never changes anything.
interface Section { title: string; slug: string; portal: 'staff' | 'admin'; body: string }
export interface AssistantReply { ok: boolean; text: string; link?: string; source?: 'guide' | 'ai' }
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
function best(q: string, guides: Section[]): Section[] {
  const qw = words(q);
  return guides.map((g) => ({ g, n: [...words(`${g.title} ${g.title} ${g.body}`)].filter((w) => qw.has(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.g);
}
const plain = (md: string) => md.replace(/^>.*$/gm, '').replace(/\*\*/g, '').replace(/\n{2,}/g, '\n').trim();
export async function askAssistant(question: string): Promise<AssistantReply> {
  const me = await requireStaff('/staff');
  const q = question.trim().slice(0, 500);
  if (q.length < 3) return { ok: false, text: 'Ask a question in a few words, for example: how do I send a final offer?' };
  if (!(await rpc<boolean>('rate_check', { p_key: `assistant:${me.id}`, p_max: 60, p_window: '1 hour' }))) return { ok: false, text: 'That is a lot of questions this hour. The guide has every task: open Guide in the menu.' };
  if ((await rpc<string>('setting_text', { p_key: 'assistant_on', p_default: 'true' })) === 'false') return { ok: false, text: 'The assistant is switched off. Open Guide in the menu for every task.' };
  const ctx = await rpc<{ role: string; name: string; guides: Section[] } | null>('assistant_context', { p_staff: me.id });
  if (!ctx) return { ok: false, text: 'Sign in again.' };
  const hits = best(q, ctx.guides);
  const link = hits[0] ? `/${hits[0].portal === 'admin' ? 'staff/guide?portal=admin' : 'staff/guide'}#${hits[0].slug}` : '/staff/guide';
  if (llmReady() && hits.length && (await rpc<{ ok: boolean }>('ai_budget_take', { p_feature: 'assistant' })).ok) {
    try {
      const today = await ask('staff_read', 'today').catch(() => ({}));
      const a = await askText(`You help ${ctx.name}, who works in ${ctx.role} at a business that buys used devices. Answer only from the guide excerpts and today's counts below, in short plain steps, naming buttons exactly as written. If they do not answer it, say so and point to the guide. Never use a long dash. Counts: ${JSON.stringify(today)}. Guides: ${JSON.stringify(hits.map((h) => ({ title: h.title, text: h.body })))}`, q, 350);
      await rpc('ai_usage_add', { p_feature: 'assistant', p_in: a.inTokens, p_out: a.outTokens, p_micro_cents: 0 });
      if (a.value) return { ok: true, text: a.value, link, source: 'ai' };
    } catch { /* the guide answer below stands */ }
  }
  if (!hits[0]) return { ok: true, text: 'I did not find that in the guide for your role. Try other words, or open Guide in the menu.', link: '/staff/guide', source: 'guide' };
  return { ok: true, text: `${hits[0].title}\n${plain(hits[0].body).slice(0, 900)}`, link, source: 'guide' };
}
