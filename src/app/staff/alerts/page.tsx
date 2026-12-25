import { ActForm } from '@/features/portal/Act';
import { Head } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { handledBy } from '@/features/portal/menu';
import { groupPerson } from '@almash/kit/alerts';
import { AlertList } from '@almash/kit/alerts/list';
import { OpenedSeen } from '@almash/kit/alerts/seen';
import { seeAlerts } from '@/server/actions/alert-seen';
import '@almash/kit/alerts/alert-list.css';
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

interface A { id: string; tier: string; title: string; body: string | null; url: string; created_at: string; read_at: string | null }
export default async function Alerts() {
  const me = await requireStaff('/staff/alerts');
  const d = await ask<{ unread: number; rows: A[] }>('staff_read', 'alerts_list');
  // an alert about a page this role may not open stays here and says who handles it
  const rows = d.rows.map((a) => { const who = handledBy(me.role, a.url ?? ''); return who ? { ...a, url: '/staff/alerts', body: [a.body, `${who} handles this.`].filter(Boolean).join(' ') } : a; });
  return (
    <>
      <Head title="Alerts" purpose="New leads, unclaimed leads, hot visitors and site checks. Each also went to your email.">{d.unread ? <ActForm call="staff_do" name="alerts_read" label="Mark all read" /> : null}</Head>
      <OpenedSeen cards={groupPerson(rows).map((g) => g.lines.map((l) => l.id))} seen={seeAlerts}><AlertList items={rows} empty="No alerts yet." /></OpenedSeen>
      <div className="mt-6 max-w-[35rem]"><AppAlertsCard /></div>
    </>
  );
}
