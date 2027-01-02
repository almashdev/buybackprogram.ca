import Link from 'next/link';
import { Inbox } from '@almash/kit/inbox/Inbox';
import '@almash/kit/inbox/inbox.css';
import { InboxChat } from '@/features/portal/InboxChat';
import { asideCols, type Aside } from '@/features/portal/leads';
import { Head, Table, Tabs } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

export const dynamic = 'force-dynamic';
// One inbox (0174, kit inbox): chats, emails, forms and the messages on a sale, one conversation a person, who waits first. Mail we set aside
// stands beside it, and nowhere else: the kit's own tab for it has no "This is a customer", so portal.css hides it.
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ view?: string; c?: string }> }) {
  const q = await searchParams, here = q.c ? `/staff/inbox?c=${encodeURIComponent(q.c)}` : '/staff/inbox';
  await requireSales(here);
  const aside = q.view === 'aside', mail = await ask<Aside[]>('staff_read', 'emails_set_aside');
  return (
    <>
      <Head title="Inbox"><Link className="pb pb--ghost btn--sm" href="/staff/inbox/write">Write to everybody who waits</Link></Head>
      <Tabs current={aside ? '/staff/inbox?view=aside' : '/staff/inbox'} items={[['/staff/inbox', 'Conversations'], ['/staff/inbox?view=aside', 'Emails set aside', mail.length]]} />
      {aside ? <><p className="pm" style={{ marginBottom: '.75rem' }}>Newsletters, receipts, codes and sales pitches. They make no lead and get no answer. One is a customer? Press the button: they get our usual reply.</p>
        <Table caption="Emails set aside" rows={mail} cols={asideCols} empty="No email is set aside." /></>
        : <><InboxChat /><Inbox subject="Your message to BuyBack Program" /></>}
    </>
  );
}
