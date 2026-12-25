import { AgentsPage, type AgentsSearch } from '@/features/agents/AgentsPage';
import { requireStaff } from '@/server/staff';

export const metadata = { title: 'Agents', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function StaffAgents({ searchParams }: { searchParams: Promise<AgentsSearch> }) {
  return <AgentsPage me={await requireStaff('/staff/agents')} base="/staff/agents" sp={await searchParams} />;
}
