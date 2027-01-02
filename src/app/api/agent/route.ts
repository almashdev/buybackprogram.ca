import { agentRoute } from '@almash/kit/agents';
import { askedIn, siteAnswer } from '@almash/kit/chat';
import { buybackChat } from '@/features/chat/brand';
import { rpc } from '@/server/db';
import { siteFacts } from '@/server/site';
import { siteAi, siteKnown } from '@/server/site-ai';

// The agents' one address (REQ-050): POST {op, args} with an agent's own key. The database checks the key, the role, the tool and
// every rule (app.agent_op, 0097), and keeps the pace; this only carries the call.
export const dynamic = 'force-dynamic';
export const POST = agentRoute((keyHash, op, args) => rpc('agent_op', { p_key_hash: keyHash, p_op: op, p_args: args }), {}, undefined,
  // before an agent starts: the site's own code, then its AI, answer a form, an email or a message when the facts hold the answer (REQ-142)
  async ({ record }) => { const text = askedIn(record); return text ? siteAnswer(buybackChat(await siteFacts(), await siteKnown()), await siteAi().catch(() => null), { text }) : null; });
