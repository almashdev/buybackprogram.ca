import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { handledBy } from '@/features/portal/menu';

interface Act { id: number; at: string; kind: string; summary: string; url: string | null; actor: string; actor_name: string }
export default async function Activity({ searchParams }: { searchParams: Promise<{ actor?: string; bug?: string; page?: string; popup?: string }> }) {
  const sp = await searchParams;
  const me = await requireStaff('/staff/activity');
  const actor = sp.actor && /^[0-9a-f-]{36}$/.test(sp.actor) ? sp.actor : undefined;
  const rows = await ask<Act[]>('staff_read', 'activity_list', actor ? { actor } : {});
  return (
    <>
      <Head title="Activity" purpose="What happened, newest first. Pick a person to see only their activity." />
      {sp.bug ? <Card title="Report a bug"><ActForm call="staff_do" name="bug_report_add" guide="bug-send" hidden={{ path: typeof sp.page === 'string' && sp.page.startsWith('/') ? sp.page.slice(0, 300) : '/staff' }} label="Send report" done="Thanks. An admin will see it under Site health."><label className="pl" htmlFor="bug">What went wrong, and on which page?</label><textarea id="bug" name="body" data-guide="bug-body" rows={3} className="pi" maxLength={4000} defaultValue={typeof sp.popup === 'string' && sp.popup ? `\n\nOpen when it happened: ${sp.popup.slice(0, 400)}` : undefined} /></ActForm></Card> : null}
      <Table caption="Activity" rows={rows} empty="No activity yet." cols={[{ head: 'When', cell: (a) => when(a.at) }, { head: 'What', cell: (a) => { const who = a.url ? handledBy(me.role, a.url) : null; return a.url && !who ? <Link href={a.url}>{a.summary}</Link> : <>{a.summary}{who ? <span className="pm ptable__sub">{who} handles this.</span> : null}</>; } },
        { head: 'Who', cell: (a) => /^[0-9a-f-]{36}$/.test(a.actor) ? <Link href={`/staff/activity?actor=${a.actor}`}>{a.actor_name}</Link> : a.actor_name }]} />
    </>
  );
}
