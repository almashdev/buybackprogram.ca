import Link from 'next/link';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface Row { id: string; status: 'open' | 'waiting' | 'closed'; created_at: string; last_at: string; waiting_since: string | null; has_email: boolean; name: string | null; owner_name: string | null; first_line: string | null; messages: number; path: string | null }
// The live chats: waiting ones first. Prices are answered by the price table; FAQ questions by the assistant; the rest wait for you.
export default async function Chats() {
  await requireSales();
  const d = await ask<{ rows: Row[]; waiting: number; answered_by: { price_table: number; ai: number; faq: number; staff: number } }>('staff_read', 'chats_list');
  return (
    <>
      <Head title="Chats" purpose="Waiting chats need a person. Once you reply, the assistant stays quiet in that chat." />
      <Card title="Last 30 days"><Kv rows={[['Waiting now', d.waiting ? <Badge tone="hot">{d.waiting}</Badge> : '0'], ['Answered from the price table', String(d.answered_by.price_table)], ['Answered from the FAQ', String(d.answered_by.faq + d.answered_by.ai)], ['Answered by staff', String(d.answered_by.staff)]]} /></Card>
      <Card title="Chats"><Table caption="Chats" rows={d.rows} empty="No chats yet." cols={[
        { head: 'First message', cell: (r) => <Link href={`/staff/chats/${r.id}`}>{r.first_line ?? 'Chat'}</Link> },
        { head: 'Status', cell: (r) => <Badge tone={r.status === 'waiting' ? 'hot' : r.status === 'open' ? 'ok' : 'muted'}>{r.status}</Badge> }, { head: 'Waiting since', cell: (r) => r.status === 'waiting' ? when(r.waiting_since) : '' },
        { head: 'Who', cell: (r) => r.name ?? '' }, { head: 'Email', cell: (r) => r.has_email ? 'given' : '' }, { head: 'Last', cell: (r) => when(r.last_at) }, { head: 'With', cell: (r) => r.owner_name ?? '' }, { head: 'Page', cell: (r) => r.path ?? '' },
      ]} /></Card>
    </>
  );
}
