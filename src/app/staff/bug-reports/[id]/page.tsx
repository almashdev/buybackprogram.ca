import { notFound } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface Bug { id: string; number: string; status: string; severity: string; page_path: string; happened: string; expected: string | null; steps: string | null; created_at: string;
  fixed_in: string | null; admin_notes: string | null; screenshots: Array<{ path: string }>; client_logs: Array<{ kind?: string; msg?: string; url?: string }>; reporter: { name: string } | null }
export default async function BugReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await requireStaff(`/staff/bug-reports/${id}`);
  const b = await ask<Bug>('staff_read', 'bug_reports', { id }).catch(() => null);
  if (!b) notFound();
  return (
    <>
      <Head title={`Bug report ${b.number}`} purpose={`Sent ${when(b.created_at)} by ${b.reporter?.name ?? 'staff'} from ${b.page_path}. Status: ${b.status.replace('wont_', "won't ")}.`} />
      <Card title="What happened"><p className="pm" style={{ whiteSpace: 'pre-wrap' }}>{b.happened}</p>{b.expected ? <><p className="pl">Expected</p><p className="pm" style={{ whiteSpace: 'pre-wrap' }}>{b.expected}</p></> : null}{b.steps ? <><p className="pl">Steps</p><p className="pm" style={{ whiteSpace: 'pre-wrap' }}>{b.steps}</p></> : null}</Card>
      {b.screenshots.length ? <Card title="Pictures">{b.screenshots.map((_, i) => <p key={i}><a href={`/staff/bug-reports/shot?id=${b.id}&n=${i}`}>Picture {i + 1}</a></p>)}</Card> : null}
      {b.client_logs.length ? <Card title="The browser's last errors"><ul>{b.client_logs.map((l, i) => <li key={i} className="pm">{l.kind}: {l.msg}{l.url ? ` (${l.url})` : ''}</li>)}</ul></Card> : null}
      {me.role === 'admin' ? <Card title="Triage">
        <ActForm call="admin_do" name="bug_report_update" hidden={{ id: b.id }} label="Save" variant="primary" done="Saved.">
          <label className="pl" htmlFor="st">Status</label><select id="st" name="status" className="pi" defaultValue={b.status}>{['new', 'triaged', 'fixed', 'wont_fix'].map((s) => <option key={s} value={s}>{s.replace('wont_', "won't ")}</option>)}</select>
          <label className="pl" htmlFor="fx">Fixed in</label><input id="fx" name="fixed_in" className="pi" maxLength={40} defaultValue={b.fixed_in ?? ''} />
          <label className="pl" htmlFor="nt">Note</label><textarea id="nt" name="note" className="pi" rows={3} maxLength={8000} defaultValue={b.admin_notes ?? ''} />
        </ActForm></Card> : b.admin_notes ? <Card title="Note from an Admin"><p className="pm">{b.admin_notes}</p></Card> : null}
    </>
  );
}
