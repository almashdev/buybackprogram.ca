import { pageField } from '@almash/kit/track';
import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { escalationFor, siteAnswer as kitAnswer } from '@almash/kit/chat';
import { buybackChat } from '@/features/chat/brand';
import { HOLD, siteAnswer } from '@/features/chat/topics';
import { fakeAnswer, type Faq } from '@/integrations/llm/fake';
import { allowed, clientKey } from './forms';
import { rpc } from './db';
import { siteFacts } from './site';
import { siteAi } from './site-ai';

export interface ChatView { status: 'open' | 'waiting' | 'closed'; has_email: boolean; messages: Array<{ id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; at: string; name: string | null }> }

/** One visitor line. A price comes from the price table (the database answers it); anything else is answered from the
 *  FAQ by plain code, then by the website's AI (REQ-142); no answer hands the chat to an agent or a person. `seller`: the person
 *  signed in on this request, whose name the desk sees. It comes from the session, never from the page. */
export async function chatSend(b: { token?: unknown; body?: unknown; visitor?: unknown; path?: unknown }, seller: { id: string } | null): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
  const who = await clientKey();
  if (!(await allowed('chat', who.key, 60, '1 hour'))) return { ok: false, message: 'That is a lot of messages. Wait a little, or use the contact form.' };
  const body = typeof b.body === 'string' ? b.body.slice(0, 1000) : '';
  try {
    const r = await rpc<{ token: string; needs_ai: boolean; faq?: Faq[]; facts?: Record<string, unknown> }>('chat_send', { p: { token: typeof b.token === 'string' ? b.token : null, body,
      visitor: typeof b.visitor === 'string' ? b.visitor.slice(0, 64) : null, path: pageField(b.path) ?? null, seller: seller?.id ?? null } });
    // Instant reply (REQ-103): a payment or legal question reads a fixed answer at once, then a person takes over. Someone who asks for a
    // person, or complains, gets a person: no word match and no AI in between (a cracked screen is a price question here)
    const why = r.needs_ai ? escalationFor(body) : null;
    if (why && why !== 'problem') { if (HOLD[why]) await rpc('chat_bot_say', { p_token: r.token, p_body: HOLD[why], p_source: 'faq' }); await rpc('chat_handoff', { p_token: r.token, p_why: `instant reply: ${why}` }); }
    else if (r.needs_ai) {
      const known = siteAnswer(body, await siteFacts());
      if (known) await rpc('chat_bot_say', { p_token: r.token, p_body: known, p_source: 'faq' });
      else await nextAnswer(r.token, body, r.faq ?? []);
    }
    return { ok: true, token: r.token };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}

/** The database's FAQ, then the website's AI, then an agent or a person. */
async function nextAnswer(token: string, question: string, faq: Faq[]): Promise<void> {
  const known = fakeAnswer(question, faq);
  if (known !== 'NO_ANSWER') { await rpc('chat_bot_say', { p_token: token, p_body: known, p_source: 'faq' }); return; }
  const a = await Promise.all([siteFacts(), siteAi()]).then(([s, ai]) => kitAnswer(buybackChat(s, faq), ai, { text: question, waits: true })).catch(() => null);
  if (a) await rpc('chat_bot_say', { p_token: token, p_body: a.reply, p_source: 'ai' });
  else await rpc('chat_handoff', { p_token: token, p_why: 'not in the FAQ' });
}

/** The chat of this key for the person signed in on this request: a chat that a seller wrote opens for that seller only. A failed read throws,
 *  so the page keeps its key and asks again. */
export const chatView = (token: string, seller: { id: string } | null): Promise<ChatView | null> => (/^[0-9a-f]{32,80}$/.test(token) ? rpc<ChatView | null>('chat_view', { p_token: token, p_seller: seller?.id ?? null }) : Promise.resolve(null));
