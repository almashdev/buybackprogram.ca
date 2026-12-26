import Link from 'next/link';
import { Badge, Card, Head, Table, Tabs, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Bug { id: string; number: string; status: string; severity: string; page_path: string; happened: string; created_at: string; reporter: { name: string } | null }
const STATUSES = [['new', 'New'], ['triaged', 'Triaged'], ['fixed', 'Fixed'], ['wont_fix', "Won't fix"]] as const;
const SEVERITY: Record<string, string> = { blocks_work: 'Blocks work', annoying: 'Annoying', cosmetic: 'Cosmetic' };
// What this person reported and where each report stands; an Admin sees every report. The Report a bug button in the menu sends a new one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requireStaff('/staff/bug-reports');
  const sp = await searchParams;
  const status = ['new', 'triaged', 'fixed', 'wont_fix', 'open'].includes(sp.status ?? '') ? sp.status! : 'open';
  const r = await ask<{ reports: Bug[]; counts: Record<string, number> }>('staff_read', 'bug_reports', { status });
  return (
    <>
      <Head title="Bug reports" purpose={me.role === 'admin' ? 'Every report, newest first. Open one to triage it.' : 'The reports you sent and where each one stands.'} />
      <Tabs current={status === 'open' ? '/staff/bug-reports' : `/staff/bug-reports?status=${status}`} items={[['/staff/bug-reports', 'Open'], ...STATUSES.map(([k, l]) => [`/staff/bug-reports?status=${k}`, l, r.counts[k] ?? 0] as [string, string, number])]} />
      <Card title="Reports"><Table caption="Bug reports" rows={r.reports} empty="No bug reports here." cols={[
        { head: 'Report', cell: (b) => <Link href={`/staff/bug-reports/${b.id}`}>{b.number}</Link> }, { head: 'When', cell: (b) => when(b.created_at) },
        { head: 'By', cell: (b) => b.reporter?.name ?? '' }, { head: 'How bad', cell: (b) => SEVERITY[b.severity] ?? b.severity }, { head: 'Page', cell: (b) => b.page_path },
        { head: 'What happened', cell: (b) => b.happened }, { head: 'Status', cell: (b) => <Badge tone={b.status === 'new' ? 'bad' : 'ok'}>{b.status.replace('wont_', "won't ")}</Badge> }]} /></Card>
    </>
  );
}
