import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tiles, when } from '@/features/portal/ui';
import { didWords } from '@/lib/job-outcome';
import { ask, requireAdmin } from '@/server/staff';

interface H { checks: Array<{ code: string; name: string; ok: boolean; detail: string | null; since: string; checked_at: string }>; jobs: Array<{ name: string; last_at: string; ok: boolean; error: string | null; ms: number | null; done: number | null; note: string | null; idle: boolean; last_work_at: string | null }>;
  errors: Array<{ at: string; path: string | null; message: string; count: number }>; bugs: Array<{ id: string; number: string; at: string; path: string | null; body: string; status: string; severity: string; by: string | null }>; outbox: { queued: number; sent_24h: number; failed: number; suppressed: number }; schema: number; data_health: Array<{ code: string; label: string; found: number; sample: string[]; checked_at: string | null }> }
export default async function Health() {
  await requireAdmin('/admin/health');
  const h = await ask<H>('admin_read', 'health_view');
  return (
    <>
      <Head title="Site health" purpose="Checked every five minutes. A check that turns red emails every Admin once." />
      <Tiles items={[{ k: 'Emails waiting', v: h.outbox.queued, warn: h.outbox.queued > 20 }, { k: 'Sent, 24 hours', v: h.outbox.sent_24h }, { k: 'Failed', v: h.outbox.failed, warn: h.outbox.failed > 0 }, { k: 'Suppressed', v: h.outbox.suppressed }]} />
      <p className="pm" style={{ marginBottom: '1rem' }}><Link href="/staff/leads?view=undelivered">See the emails that did not arrive</Link>. Database schema {String(h.schema).padStart(4, '0')}</p>
      <Card title="Checks"><Table caption="Site checks" rows={h.checks} cols={[{ head: 'Check', cell: (c) => c.name }, { head: 'State', cell: (c) => c.ok ? <Badge tone="ok">passing</Badge> : <Badge tone="bad">failing</Badge> }, { head: 'Detail', cell: (c) => c.detail ?? '' }, { head: 'Since', cell: (c) => when(c.since) }, { head: 'Last run', cell: (c) => when(c.checked_at) }]} /></Card>
      <Card title="Data health" warn={h.data_health.some((x) => x.found > 0)}><p className="pm" style={{ marginBottom: '.5rem' }}>Records that do not add up, checked every night. Each finding opens one to-do for Admin and closes by itself when it is fixed.</p>
        <Table caption="Data health" rows={h.data_health} cols={[{ head: 'Check', cell: (x) => x.label }, { head: 'Found', num: true, cell: (x) => x.found ? <Badge tone="bad">{x.found}</Badge> : <Badge tone="ok">0</Badge> }, { head: 'Examples', cell: (x) => x.sample.join(', ') }, { head: 'Checked', cell: (x) => when(x.checked_at) }]} />
        <div className="pf__nowrap" style={{ marginTop: '.5rem' }}><ActForm call="admin_do" name="data_health_run" label="Check now" done="Checked." /></div></Card>
      <Card title="Scheduled jobs"><Table caption="Jobs" rows={h.jobs} empty="No job has run yet. The server's scheduler calls the minute tick." cols={[{ head: 'Job', cell: (j) => j.name }, { head: 'Last run', cell: (j) => when(j.last_at) }, { head: 'Result', cell: (j) => j.ok ? <Badge tone={j.idle ? 'warm' : 'ok'}>{j.idle ? 'did nothing' : 'ok'}</Badge> : <div className="ptable__long"><Badge tone="bad">failed</Badge> {j.error ?? ''}</div> }, { head: 'What it did', cell: (j) => <div className="ptable__long">{didWords(j)}</div> }, { head: 'Last did something', cell: (j) => j.last_work_at ? when(j.last_work_at) : '' }, { head: 'Took', num: true, cell: (j) => j.ms === null ? '' : `${j.ms} ms` }]} /></Card>
      <Card title="Browser errors"><Table caption="Browser errors" rows={h.errors} empty="No browser errors recorded." cols={[{ head: 'Last seen', cell: (e) => when(e.at) }, { head: 'Page', cell: (e) => e.path ?? '' }, { head: 'Message', cell: (e) => <div className="ptable__long">{e.message}</div> }, { head: 'Times', num: true, cell: (e) => e.count }]} /></Card>
      <Card title="Bug reports"><Table caption="Bug reports" rows={h.bugs} empty="No bug reports." cols={[{ head: 'When', cell: (b) => when(b.at) }, { head: 'By', cell: (b) => b.by ?? '' }, { head: 'Report', cell: (b) => <div className="ptable__long"><Link href={`/staff/bug-reports/${b.id}`}>{b.number}: {b.body}</Link></div> }, { head: 'Status', cell: (b) => b.status }]} /></Card>
    </>
  );
}
