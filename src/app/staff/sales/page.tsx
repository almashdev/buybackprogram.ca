import { ActForm } from '@/features/portal/Act';
import { saleCols, type SaleRow } from '@/features/portal/sales';
import { Card, Head, Table, Tabs } from '@/features/portal/ui';
import { DevicePick } from '@/features/portal/DevicePick';
import { catalogue } from '@/server/site';
import { ask, requireStaff } from '@/server/staff';

const VIEWS = [['offers', 'Offers out'], ['coming', 'On their way'], ['late', 'Late to arrive'], ['here', 'With us'], ['done', 'Paid'], ['ended', 'Ended']] as const;
export default async function Sales({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const me = await requireStaff('/staff/sales');
  const sp = await searchParams;
  const view = VIEWS.some(([v]) => v === sp.view) ? sp.view! : 'offers';
  const q = sp.q?.trim().slice(0, 60) || null;
  const [d, cat] = await Promise.all([ask<{ rows: SaleRow[]; counts: Record<string, number> }>('staff_read', 'sales_list', { view, q }), catalogue()]);
  return (
    <>
      <Head title="Sales" purpose="Every sale from offer to payout. Each stage shows what happens next and who does it." />
      <Tabs current={`/staff/sales?view=${view}`} items={VIEWS.map(([v, l]) => [`/staff/sales?view=${v}`, l, d.counts[v] ?? 0] as [string, string, number])} />
      <form className="pf pf--inline" style={{ marginBottom: '1rem' }} action="/staff/sales"><input type="hidden" name="view" value={view} /><label className="sr-only" htmlFor="q">Search by code, device or seller</label><input id="q" name="q" className="pi" placeholder="Code, device or seller" defaultValue={q ?? ''} /><button className="pb">Search</button></form>
      <Card title={VIEWS.find(([v]) => v === view)![1]}><Table caption="Sales" list={{ find: false, filters: ['Status', 'Sales owner'] }} rows={d.rows} cols={saleCols} empty={view === 'late' ? 'Every device on its way is in time.' : 'No sales at this stage.'} /></Card>
      {me.role === 'admin' || me.role === 'sales' ? <Card title="Walk-in sale"><p className="pm" style={{ marginBottom: '.5rem' }}>For a seller at the counter. Makes the offer; the seller then signs on this screen or on their phone from the sale page.</p>
        <ActForm call="staff_do" name="sale_walk_in" label="Start the sale" done="Started. Open it from Offers out.">
          <label className="pl" htmlFor="w-name">Seller's full name</label><input id="w-name" name="name" className="pi" maxLength={120} />
          <label className="pl" htmlFor="w-email">Email address</label><input id="w-email" name="email" type="email" className="pi" />
          <label className="pl" htmlFor="w-phone">Mobile number (optional, with +1)</label><input id="w-phone" name="phone" className="pi" />
          <DevicePick id="w" types={cat.types} conditions={cat.conditions} /><label className="pm"><input type="checkbox" name="b:carrier_locked" /> Carrier locked</label>
        </ActForm></Card> : null}
    </>
  );
}
