import Link from 'next/link';
import { Badge, Card, Head, Table } from '@/features/portal/ui';
import { sortUnanswered, waitWords } from '@/features/unanswered/model';
import { ask, requireSales } from '@/server/staff';

interface Row { kind: 'lead' | 'chat'; id: string; name: string; preview: string | null; waiting_since: string; minutes: number; late: boolean; url: string }
export const dynamic = 'force-dynamic';
// Every lead with no first reply and every chat waiting for a person, longest wait first. Late ones are marked.
export default async function Unanswered() {
  await requireSales('/staff/unanswered');
  const d = await ask<{ rows: Row[]; late_after_chat_minutes: number }>('staff_read', 'unanswered_list');
  const rows = sortUnanswered(d.rows);
  const late = rows.filter((r) => r.late).length;
  return (
    <>
      <Head title="Unanswered" purpose={`Every lead with no first reply and every chat waiting for a person. A chat is late after ${d.late_after_chat_minutes} minutes; a lead is late after its reply target.`} />
      <Card title={`${rows.length} waiting${late ? `, ${late} late` : ''}`} warn={late > 0}>
        <Table caption="Unanswered" rows={rows} empty="Everyone has an answer." cols={[
          { head: 'Who', cell: (r) => r.name }, { head: 'What', cell: (r) => (r.kind === 'chat' ? 'Chat' : 'Lead') },
          { head: 'Said', cell: (r) => r.preview ?? '' },
          { head: 'Waiting', cell: (r) => (r.late ? <Badge tone="hot">{waitWords(r.minutes)}</Badge> : waitWords(r.minutes)) },
          { head: '', cell: (r) => <Link className="btn btn--sm btn--primary" href={r.url}>{r.kind === 'chat' ? 'Reply' : 'Open'}</Link> }]} />
      </Card>
    </>
  );
}
