import Link from 'next/link';
import { KIND } from '@/features/portal/leads';
import { Card, Head, Table, when } from '@/features/portal/ui';
import { WaitsWrite } from '@/features/portal/WaitsWrite';
import type { NotWritten, WaitsLook } from '@/features/portal/waits';
import { ask, requireSales } from '@/server/staff';

export const dynamic = 'force-dynamic';
// One message to everybody who waits (0182): first who and what, then Send. It is no answer: they stay in the inbox.
export default async function WritePage() {
  const me = await requireSales('/staff/inbox/write'), d = await ask<WaitsLook>('staff_read', 'waits_write_look');
  return (
    <>
      <Head title="Write to everybody who waits" purpose="Read who gets it and the words. Take the tick away to leave a person out. Then send once."><Link className="pb pb--ghost btn--sm" href="/staff/inbox">Back to the inbox</Link></Head>
      <Card title={d.count ? `Who gets it: ${d.count > d.rows.length ? `the first ${d.rows.length} of ${d.count}` : d.count}` : 'Nobody to write to'}>
        <p className="pm" style={{ marginBottom: '.5rem' }}>{d.count ? 'The longest wait is first. They keep their place in the inbox until somebody answers them.' : `Everybody who wrote in the last ${d.days} days has an answer, or is with a person or an agent, or had an email from us today.`}{me.role === 'admin' ? <> The words are in <Link className="underline" href="/admin/settings">Settings</Link>, Leads and timers.</> : null}</p>
        <WaitsWrite d={d} rows={d.rows.map((r) => ({ id: r.id, who: r.name || r.email, line: `${KIND[r.kind] ?? 'Message'}, ${r.email}, waits since ${when(r.since)}`, text: r.text }))} />
      </Card>
      <Card title="Left out"><Table caption="Left out" rows={d.out} empty="Nobody is left out." cols={[
        { head: 'Who', cell: (r: NotWritten) => <Link href={`/staff/leads/${r.id}`}>{r.name || 'No name given'}</Link> },
        { head: 'Why', cell: (r: NotWritten) => r.why },
        { head: 'Type', cell: (r: NotWritten) => KIND[r.kind] ?? 'Message' },
        { head: 'Waits since', cell: (r: NotWritten) => when(r.since) }]} /></Card>
    </>
  );
}
