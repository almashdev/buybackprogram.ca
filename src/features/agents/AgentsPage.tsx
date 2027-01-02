import { AgentsPanel } from '@almash/kit/agents/view';
import type { AgentOverview } from '@almash/kit/agents';
import '@almash/kit/agents/agents.css';
import './agents.css';
import { Head } from '@/features/portal/ui';
import { rpc } from '@/server/db';
import type { Staff } from '@/server/staff';
import { deskAct } from './actions';

export interface AgentsSearch { ok?: string; m?: string }

/** The Agents page (REQ-050), one for the Admin portal and the staff portal: the database gives each person what they may see and do. */
export async function AgentsPage({ me, base, sp }: { me: Staff; base: '/admin/agents' | '/staff/agents'; sp: AgentsSearch }) {
  const d = await rpc<AgentOverview>('agent_overview', { p_staff: me.id });
  return (<>
    <Head title={base === '/admin/agents' ? 'Agent settings' : 'Agents'} purpose="Five agents, each for one part of the work. Ask one for help, and see what it did." />
    <AgentsPanel d={d} act={deskAct.bind(null, base)} notice={sp.m ? { text: sp.m.slice(0, 300), bad: sp.ok !== '1' } : null} />
  </>);
}
