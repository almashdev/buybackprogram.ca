import { agentRoute } from '@almash/kit/agents';
import { rpc } from '@/server/db';

// The agents' one address (REQ-050): POST {op, args} with an agent's own key. The database checks the key, the role, the tool and
// every rule (app.agent_op, 0097), and keeps the pace; this only carries the call.
export const dynamic = 'force-dynamic';
export const POST = agentRoute((keyHash, op, args) => rpc('agent_op', { p_key_hash: keyHash, p_op: op, p_args: args }));
