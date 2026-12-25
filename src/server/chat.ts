import { pageField } from '@almash/kit/track';
import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { escalationFor } from '@almash/kit/chat';
import { HOLD, siteAnswer } from '@/features/chat/topics';
import { answerFromFaq, type Faq } from '@/integrations/llm';
import { allowed, clientKey } from './forms';
import { rpc } from './db';
import { siteFacts } from './site';

export interface ChatView { status: 'open' | 'waiting' | 'closed'; has_email: boolean; messages: Array<{ id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; at: string; name: string | null }> }

/** One visitor line. A price comes from the price table (the database answers it); anything else is answered from the
 *  FAQ by plain code; no answer hands the chat to a person. */
export async function chatSend(b: { token?: unknown; body?: unknown; visitor?: unknown; path?: unknown }): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
  const who = await clientKey();
  if (!(await allowed('chat', who.key, 60, '1 hour'))) return { ok: false, message: 'That is a lot of messages. Wait a little, or use the contact form.' };
  const body = typeof b.body === 'string' ? b.body.slice(0, 1000) : '';
  try {
    const r = await rpc<{ token: string; needs_ai: boolean; faq?: Faq[]; facts?: Record<string, unknown> }>('chat_send', { p: { token: typeof b.token === 'string' ? b.token : null, body,
      visitor: typeof b.visitor === 'string' ? b.visitor.slice(0, 64) : null, path: pageField(b.path) ?? null } });
    // Instant reply (REQ-103): a payment or legal question reads a fixed answer at once, then a person takes over
    const why = r.needs_ai ? escalationFor(body) : null;
    if (why && HOLD[why]) { await rpc('chat_bot_say', { p_token: r.token, p_body: HOLD[why], p_source: 'faq' }); await rpc('chat_handoff', { p_token: r.token, p_why: `instant reply: ${why}` }); }
    else if (r.needs_ai) {
      const known = siteAnswer(body, await siteFacts());
      if (known) await rpc('chat_bot_say', { p_token: r.token, p_body: known, p_source: 'faq' });
      else await aiAnswer(r.token, body, r.faq ?? [], r.facts ?? {});
    }
    return { ok: true, token: r.token };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}

async function aiAnswer(token: string, question: string, faq: Faq[], facts: Record<string, unknown>): Promise<void> {
  const budget = await rpc<{ ok: boolean; reason?: string }>('ai_budget_take', { p_feature: 'chat' });
  if (!budget.ok) { await rpc('chat_handoff', { p_token: token, p_why: `assistant paused: ${budget.reason ?? 'allowance'}` }); return; }
  try {
    const model = await rpc<string>('setting_text', { p_key: 'ai_model', p_default: 'claude-haiku-4-5' });
    const a = await answerFromFaq(question, faq, facts, model);
    if (a.inTokens || a.outTokens) await rpc('ai_usage_add', { p_feature: 'chat', p_in: a.inTokens, p_out: a.outTokens, p_micro_cents: a.microCents });
    if (!a.text || a.text.includes('NO_ANSWER')) await rpc('chat_handoff', { p_token: token, p_why: 'not in the FAQ' });
    else await rpc('chat_bot_say', { p_token: token, p_body: a.text, p_source: 'faq' });
  } catch { await rpc('chat_handoff', { p_token: token, p_why: 'the assistant could not answer' }); }
}

export const chatView = (token: string): Promise<ChatView | null> => (/^[0-9a-f]{32,80}$/.test(token) ? rpc<ChatView | null>('chat_view', { p_token: token }).catch(() => null) : Promise.resolve(null));
