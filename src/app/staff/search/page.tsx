import Link from 'next/link';
import { pagesLike } from '@/features/portal/menu';
import { STATUS } from '@/features/portal/sales';
import { Badge, Card, Head } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

export interface Hit { kind: 'sale' | 'lead' | 'model' | 'seller' | 'dispute' | 'invoice'; title: string; detail: string | null; status?: string; url: string }
const KINDS: Array<[Hit['kind'], string]> = [['sale', 'Sales'], ['lead', 'Leads'], ['seller', 'Sellers'], ['dispute', 'Disputes'], ['invoice', 'Invoices'], ['model', 'Models']];
// One search for the desk. The database returns only what this role may open (app.desk_search).
export default async function DeskSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireStaff('/staff/search');
  const q = String((await searchParams).q ?? '').trim().slice(0, 60);
  const hits = q.length > 1 ? await ask<Hit[]>('staff_read', 'desk_search', { q }) : [], pages = pagesLike(me.role, q);
  return (
    <>
      <Head title="Find anything" purpose="A sale code, name, email, end of a phone number, tracking number, IMEI, model or page." />
      <form action="/staff/search" className="pf pf--inline psearch" role="search"><label className="sr-only" htmlFor="ds-q">Search the desk</label><input id="ds-q" name="q" type="search" className="pi" defaultValue={q} maxLength={60} autoFocus autoComplete="off" /><button className="pb pb--primary">Search</button></form>
      {KINDS.map(([k, title]) => { const rows = hits.filter((h) => h.kind === k); return rows.length ? <Card key={k} title={title}><ul className="plist">{rows.map((h) => (
        <li key={h.url}><Link href={h.url}>{h.title}</Link> {h.status ? <Badge>{STATUS[h.status] ?? h.status.replace(/_/g, ' ')}</Badge> : null}{h.detail ? <span className="pm">{h.detail}</span> : null}</li>))}</ul></Card> : null; })}
      {pages.length ? <Card title="Pages"><ul className="plist">{pages.map((p) => <li key={p.href}><Link href={p.href}>{p.label}</Link></li>)}</ul></Card> : null}
      {q.length > 1 && !hits.length && !pages.length ? <Card title="Nothing found"><p className="pm">Nothing you may open matches "{q}". Try a sale code such as BB-7K3M9Q, or a part of the name.</p></Card> : null}
    </>
  );
}
