import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';

interface Row { service: string; label: string; unit: string; used_text: string; limit_text: string; pct: number; level: 'ok' | 'warn' | 'limit'; warn_pct: number; on_limit: 'alert' | 'pause' | 'degrade'; limit_setting: string | null; daily_limit: number | null; money_today: string | null; money_30d: string | null; days: Array<{ day: string; used: number; level: string }> }
const AT_LIMIT: Record<Row['on_limit'], string> = { alert: 'Alert only', pause: 'Pauses until midnight', degrade: 'Search pages serve saved copies' };

// Usage, for Admin: every paid or limited service today, its rule, and what it costs, so a limit is never a surprise.
export default async function Usage() {
  await requireAdmin('/admin/usage');
  const d = await ask<{ rows: Row[] }>('admin_read', 'usage_view');
  return (
    <>
      <Head title="Usage" purpose="What each service used today against its limit, and what it costs. You get an alert and an email at the warning share and again at the limit. Figures refresh every 10 minutes." />
      <Card title="Today"><Table caption="Usage today" rows={d.rows} cols={[
        { head: 'Service', cell: (r) => r.label },
        { head: 'Used', num: true, cell: (r) => r.used_text },
        { head: 'Limit', num: true, cell: (r) => r.limit_text },
        { head: 'Share', num: true, cell: (r) => <Badge tone={r.level === 'limit' ? 'bad' : r.level === 'warn' ? 'warm' : 'ok'}>{r.pct}%</Badge> },
        { head: 'Cost today', num: true, cell: (r) => r.money_today ?? '' },
        { head: 'Cost, 30 days', num: true, cell: (r) => r.money_30d ?? '' },
        { head: 'At the limit', cell: (r) => AT_LIMIT[r.on_limit] },
      ]} /></Card>
      <Card title="Rules"><p className="pm" style={{ marginBottom: '.5rem' }}>The warning share is the percent of the limit that sends the first alert. The email limit and the assistant allowance are set in Settings, so they are changed there.</p>
        <Table caption="Usage rules" rows={d.rows} cols={[{ head: 'Service', cell: (r) => r.label }, { head: 'Change', cell: (r) => (
          <ActForm call="admin_do" name="usage_rule_set" hidden={{ service: r.service, ...(r.limit_setting ? { daily_limit: '1' } : {}) }} label="Save" inline done="Saved.">
            <label className="sr-only" htmlFor={`u-w-${r.service}`}>Warning share in percent</label><input id={`u-w-${r.service}`} name="warn_pct" className="pi" inputMode="numeric" defaultValue={String(r.warn_pct)} style={{ width: '5rem' }} />
            {r.limit_setting ? <span className="pm">Limit in Settings</span> : <><label className="sr-only" htmlFor={`u-l-${r.service}`}>Daily limit</label><input id={`u-l-${r.service}`} name="daily_limit" className="pi" inputMode="decimal" defaultValue={String(r.daily_limit ?? '')} style={{ width: '7rem' }} /></>}
          </ActForm>) }]} />
        <p className="pm">Columns of the form: warning share in percent, daily limit in the service&apos;s own unit.</p></Card>
      <Card title="Last 14 days"><Table caption="Usage by day" rows={d.rows} cols={[{ head: 'Service', cell: (r) => r.label }, { head: 'Days at a warning or the limit', cell: (r) => r.days.filter((x) => x.level !== 'ok').map((x) => x.day.slice(5)).join(', ') || 'none' }]} /></Card>
    </>
  );
}
