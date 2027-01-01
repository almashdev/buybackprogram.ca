import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface Chat { id: string; status: 'open' | 'waiting' | 'closed'; email: string | null; name: string | null; lead_id: string | null; path: string | null; visitor: string | null; created_at: string; owner_name: string | null;
  messages: Array<{ id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; at: string; source: string | null; staff: string | null }> }
const SRC: Record<string, string> = { price_table: 'price table', faq: 'FAQ', ai: 'assistant', handoff: 'hand-off', rule: 'automatic' };
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSales();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const c = await ask<Chat | null>('staff_read', 'chat_get', { id });
  if (!c) notFound();
  return (
    <>
      <Head title="Chat" purpose="Your reply shows at once. Sign with your first name only; never name another business."><Badge tone={c.status === 'waiting' ? 'hot' : 'muted'}>{c.status}</Badge></Head>
      <div className="pgrid"><div>
        <Card title="Conversation"><ul>{c.messages.map((m) => <li key={m.id} className="pm" style={{ padding: '.45rem 0', borderBottom: '1px solid var(--p-line)' }}>
          <b>{m.sender === 'visitor' ? c.name ?? 'Visitor' : m.sender === 'staff' ? m.staff ?? 'Staff' : `Assistant (${SRC[m.source ?? ''] ?? m.source ?? 'automatic'})`}</b> {when(m.at)}<br />{m.body}</li>)}</ul>
          {c.status !== 'closed' ? <div style={{ marginTop: '.75rem' }}><ActForm call="staff_do" name="chat_reply" hidden={{ id }} label="Reply" variant="primary" done="It is in the chat. A visitor who left also gets it by email, if we have their address.">
            <label className="sr-only" htmlFor="cr-body">Reply</label><textarea id="cr-body" name="body" rows={3} className="pi" maxLength={2000} /></ActForm></div> : null}
        </Card></div>
        <div><Card title="Visitor"><Kv rows={[['Name', c.name], ['Email', c.email], ['Lead', c.lead_id ? <Link href={`/staff/leads/${c.lead_id}`}>Open the lead</Link> : c.name ? 'none: they have an account' : 'none yet: the lead is made when they type an email address'],
          ['Visits', c.visitor ? <Link href={`/staff/visitors?vid=${c.visitor}`}>See what they looked at</Link> : null], ['Started on', c.path], ['Started', when(c.created_at)], ['With', c.owner_name]]} /></Card>
          {c.status !== 'closed' ? <Card title="Close"><ActForm call="staff_do" name="chat_close" hidden={{ id }} label="Close the chat" done="Closed. The visitor gets the transcript when they gave an email." /></Card> : null}</div>
      </div>
    </>
  );
}
