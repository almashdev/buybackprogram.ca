import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, when } from '@/features/portal/ui';
import { CompanyForm, Messages } from '@/features/outreach/parts';
import { KIND, blockWords, canChange, canReturn, canStop, sourceWords, statusTone, statusWord, type Company } from '@/features/outreach/words';
import { ask, requireSales } from '@/server/staff';

// One company of the outreach list: where its address comes from, its messages and its history.
export default async function OutreachCompany({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSales(`/staff/outreach/${id}`);
  const p = await ask<Company | null>('staff_read', 'outreach_get', { id });
  if (!p) notFound();
  const block = p.status === 'writing' ? blockWords(p.state) : null;
  return (
    <>
      <Live topics={['outreach']} />
      <p className="mb-2"><Link className="underline" href="/staff/outreach">Outreach</Link></p>
      <Head title={p.company} purpose={`${KIND[p.kind]}, ${p.place}`} />
      {block ? <section className="pc pc--warn" role="status"><p>{block}</p></section> : null}
      <Card title="Details"><Kv rows={[['Status', <Badge key="s" tone={statusTone(p.status)}>{statusWord(p)}</Badge>], ['Email', p.email], ['Why we may write', sourceWords(p)],
        ['Page', p.found_url ? <a className="underline" href={p.found_url} target="_blank" rel="noopener noreferrer nofollow">{p.found_url}</a> : null], ['Why it fits', p.fits], ['Emails sent', `${p.sent} of 3`], ['Next email', p.next_at ? `from ${when(p.next_at)}` : null], ['Added', `${when(p.created_at)}${p.added_by ? `, ${p.added_by}` : ''}`],
        ['Lead', p.lead_id ? <Link className="underline" href={`/staff/leads/${p.lead_id}`}>Open the lead</Link> : null]]} />
        <div className="pf" style={{ marginTop: '.75rem' }}>
          {p.status === 'ready' ? <ActForm call="staff_do" name="outreach_ask" hidden={{ id: p.id }} label="Ask an Admin to approve" variant="primary" go="/staff/outreach?view=approve" /> : null}
          {canReturn(p) ? <ActForm call="staff_do" name="outreach_again" hidden={{ id: p.id }} label="Put it back on the list" done="It is ready again." /> : null}
          {canStop(p) ? <ActForm call="staff_do" name="outreach_stop" hidden={{ id: p.id }} label="Do not write to them" variant="danger" done="Stopped."><label className="pl" htmlFor="os-w">Why (optional)</label><input id="os-w" name="why" className="pi" maxLength={300} /></ActForm> : null}</div></Card>
      {p.messages.length ? <Card title="Messages"><Messages rows={p.messages} open={p.messages.find((m) => m.status !== 'sent')?.step ?? 3} /></Card> : null}
      <Card title="History"><ul className="plist">{p.history.map((h, i) => <li key={i}>{h.what}<span className="pm">{when(h.at)}{h.by ? `, ${h.by}` : ''}</span></li>)}</ul></Card>
      {canChange(p) ? <details className="pc"><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Change the details</summary><div style={{ marginTop: '.75rem' }}><CompanyForm p={p} /></div></details> : null}
    </>
  );
}
