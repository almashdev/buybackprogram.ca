import { AgentsPage, type AgentsSearch } from '@/features/agents/AgentsPage';
import { requireAdmin } from '@/server/staff';

export const metadata = { title: 'Agent settings', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminAgents({ searchParams }: { searchParams: Promise<AgentsSearch> }) {
  return <AgentsPage me={await requireAdmin('/admin/agents')} base="/admin/agents" sp={await searchParams} />;
}
