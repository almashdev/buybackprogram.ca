import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Head, Table, when } from '@/features/portal/ui';
import { ask } from '@/server/staff';
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

interface A { id: string; tier: string; title: string; url: string; created_at: string; read_at: string | null }
export default async function Alerts() {
  const d = await ask<{ unread: number; rows: A[] }>('staff_read', 'alerts_list');
  return (
    <>
      <Head title="Alerts" purpose="New leads, unclaimed leads, hot visitors and site checks. Each also went to your email.">{d.unread ? <ActForm call="staff_do" name="alerts_read" label="Mark all read" /> : null}</Head>
      <Table caption="Alerts" rows={d.rows} empty="No alerts yet." cols={[{ head: 'When', cell: (a) => when(a.created_at) }, { head: 'Alert', cell: (a) => <Link href={a.url}>{a.title}</Link> }, { head: 'Tier', cell: (a) => a.tier === 'urgent' ? <Badge tone="hot">urgent</Badge> : a.tier }, { head: 'Read', cell: (a) => a.read_at ? 'Read' : <Badge tone="warm">new</Badge> }]} />
      <div className="mt-6 max-w-[560px]"><AppAlertsCard /></div>
    </>
  );
}
