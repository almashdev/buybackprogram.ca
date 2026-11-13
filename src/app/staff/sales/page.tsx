import { ActForm } from '@/features/portal/Act';
import { saleCols, type SaleRow } from '@/features/portal/sales';
import { Card, Head, Table, Tabs } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

const VIEWS = [['offers', 'Offers out'], ['coming', 'On their way'], ['here', 'With us'], ['done', 'Paid'], ['ended', 'Ended']] as const;
export default async function Sales({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const me = await requireStaff('/staff/sales');
  const sp = await searchParams;
  const view = VIEWS.some(([v]) => v === sp.view) ? sp.view! : 'offers';
  const q = sp.q?.trim().slice(0, 60) || null;
  const d = await ask<{ rows: SaleRow[]; counts: Record<string, number> }>('staff_read', 'sales_list', { view, q });
  return (
    <>
      <Head title="Sales" purpose="Every sale from offer to payout. Each stage shows what happens next and who does it." />
      <Tabs current={`/staff/sales?view=${view}`} items={VIEWS.map(([v, l]) => [`/staff/sales?view=${v}`, l, d.counts[v] ?? 0] as [string, string, number])} />
      <form className="pf pf--inline" style={{ marginBottom: '1rem' }} action="/staff/sales"><input type="hidden" name="view" value={view} /><label className="sr-only" htmlFor="q">Search by code, device or seller</label><input id="q" name="q" className="pi" placeholder="Code, device or seller" defaultValue={q ?? ''} /><button className="pb">Search</button></form>
      <Card title={VIEWS.find(([v]) => v === view)![1]}><Table caption="Sales" rows={d.rows} cols={saleCols} empty="No sales at this stage." /></Card>
      {me.role === 'admin' || me.role === 'sales' ? <Card title="Walk-in sale"><p className="pm" style={{ marginBottom: '.5rem' }}>For a seller at the counter. Makes the offer; the seller then signs on this screen or on their phone from the sale page.</p>
        <ActForm call="staff_do" name="sale_walk_in" label="Start the sale" done="Started. Open it from Offers out.">
          <label className="pl" htmlFor="w-name">Seller's full name</label><input id="w-name" name="name" className="pi" maxLength={120} />
          <label className="pl" htmlFor="w-email">Email address</label><input id="w-email" name="email" type="email" className="pi" />
          <label className="pl" htmlFor="w-phone">Mobile number (optional, with +1)</label><input id="w-phone" name="phone" className="pi" />
          <label className="pl" htmlFor="w-model">Model address (for example iphone-13)</label><input id="w-model" name="model" className="pi" />
          <label className="pl" htmlFor="w-storage">Storage (for example 128GB)</label><input id="w-storage" name="storage" className="pi" />
          <label className="pl" htmlFor="w-cond">Condition</label><select id="w-cond" name="condition" className="pi"><option value="like-new">Like new</option><option value="good">Good</option><option value="fair">Fair</option><option value="broken">Broken or cracked</option></select>
        </ActForm></Card> : null}
    </>
  );
}
