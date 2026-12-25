import { ActForm } from '@/features/portal/Act';
import { Head } from '@/features/portal/ui';
import { ask } from '@/server/staff';
import { AlertList } from '@almash/kit/alerts/list';
import '@almash/kit/alerts/alert-list.css';
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

interface A { id: string; tier: string; title: string; body: string | null; url: string; created_at: string; read_at: string | null }
export default async function Alerts() {
  const d = await ask<{ unread: number; rows: A[] }>('staff_read', 'alerts_list');
  return (
    <>
      <Head title="Alerts" purpose="New leads, unclaimed leads, hot visitors and site checks. Each also went to your email.">{d.unread ? <ActForm call="staff_do" name="alerts_read" label="Mark all read" /> : null}</Head>
      <AlertList items={d.rows} empty="No alerts yet." />
      <div className="mt-6 max-w-[35rem]"><AppAlertsCard /></div>
    </>
  );
}
