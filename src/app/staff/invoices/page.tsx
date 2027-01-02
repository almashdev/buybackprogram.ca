import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LIST_VIEWS, STATES, TONE, isView, type List } from '@/features/invoices/doc';
import { Live } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, Tiles } from '@/features/portal/ui';
import { cadExact } from '@/lib/cad';
import { shortDay } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';

// Invoices to any person or company. Finance and Admin write them; Sales see those tied to their own leads.
export default async function Invoices({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const me = await requireStaff('/staff/invoices');
  if (!['admin', 'finance', 'sales'].includes(me.role)) redirect('/staff');
  const s = await searchParams, view = isView(s.view) ? s.view : 'all', q = String(s.q ?? '').trim().slice(0, 60), more = q ? `&q=${encodeURIComponent(q)}` : '';
  const d = await ask<List>('staff_read', 'invoices', { view, q });
  return (
    <>
      <Live topics={['invoices']} />
      <Head title="Invoices" purpose={d.may_write ? 'Write, send and collect. An invoice is never deleted.' : 'Invoices of your own leads. Finance writes them.'}>{d.may_write ? <Link className="pb pb--primary" data-bm="primary" href="/staff/invoices/new">New invoice</Link> : null}</Head>
      <Tiles items={[{ k: 'Owed to us', v: cadExact(d.totals.owed_cents), href: '/staff/invoices?view=open' }, { k: 'Late', v: cadExact(d.totals.late_cents), warn: d.totals.late > 0, href: '/staff/invoices?view=late' }, { k: 'Drafts', v: d.totals.drafts, href: '/staff/invoices?view=draft' }, { k: 'Received, 30 days', v: cadExact(d.totals.paid_30d_cents) }]} />
      <Tabs current={`/staff/invoices?view=${view}${more}`} items={LIST_VIEWS.map(([v, l]): [string, string] => [`/staff/invoices?view=${v}${more}`, l])} />
      <Card title={LIST_VIEWS.find(([v]) => v === view)![1]}>
        <form action="/staff/invoices" className="pf pf--inline" role="search" style={{ marginBottom: '.75rem' }}><input type="hidden" name="view" value={view} /><label className="sr-only" htmlFor="il-q">Number, name, company or email</label><input id="il-q" name="q" type="search" className="pi" defaultValue={q} maxLength={60} placeholder="Number, name or email" autoComplete="off" /><button className="pb btn--sm">Search</button>{q ? <Link className="pm underline" href={`/staff/invoices?view=${view}`}>Show all</Link> : null}</form>
        <Table caption="Invoices" list={{ tools: false }} rows={d.rows} empty={q ? 'No invoice matches that search.' : view === 'late' ? 'Nothing is late.' : 'No invoices here yet.'} cols={[
          { head: 'Invoice', cell: (i) => <Link href={`/staff/invoices/${i.id}`}>{i.number}</Link> }, { head: 'For', cell: (i) => <>{i.who}{i.person ? <><br /><span className="pm">{i.person}</span></> : null}</> },
          { head: 'State', cell: (i) => <>{i.late ? <Badge tone="bad">late</Badge> : <Badge tone={TONE[i.state]}>{STATES[i.state]}</Badge>}{i.changing ? <> <Badge tone="warm">change not sent</Badge></> : null}</> },
          { head: 'Sent', cell: (i) => shortDay(i.issued_on) }, { head: 'Due', cell: (i) => shortDay(i.due_on) }, { head: 'Total', num: true, cell: (i) => cadExact(i.total_cents) }, { head: 'Still owed', num: true, cell: (i) => (i.owed_cents ? cadExact(i.owed_cents) : '') }]} />
      </Card>
    </>
  );
}
