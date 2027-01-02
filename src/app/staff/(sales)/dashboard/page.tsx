import { exact } from '@/lib/cad';
import { sourceName } from '@/lib/source-words';
import { Card, Head, Table, Tabs, Tiles } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface D { days: number; funnel: Record<string, number>; paid_cents: number; avg_first_reply_minutes: number | null; avg_days_to_payout: number | null; regrade_rate_pct: number | null;
  by_person: Array<{ name: string; offers: number; accepted: number; paid_cents: number }>; by_source: Array<{ source: string; leads: number; accepted: number }> }
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '');
// The Sales dashboard: the funnel from quote to payout, how fast we are, and where sellers come from.
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireSales('/staff/dashboard');
  const days = [7, 30, 90].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const [d, chats] = await Promise.all([ask<D>('staff_read', 'sales_dashboard', { days }), ask<{ answered_by: { price_table: number; ai: number; faq: number; staff: number } }>('staff_read', 'chats_list').then((x) => x.answered_by)]);
  const f = d.funnel;
  return (
    <>
      <Head title="Sales dashboard" purpose="Where sellers drop off, how fast we answer and pay, and what brings sales." />
      <Tabs current={`/staff/dashboard?days=${days}`} items={[7, 30, 90].map((n) => [`/staff/dashboard?days=${n}`, `Last ${n} days`] as [string, string])} />
      <Tiles title="From quote to yes" items={[{ k: 'Quotes shown', v: f.quotes ?? 0 }, { k: 'Sell requests', v: <>{f.leads ?? 0}{f.quotes ? <small>{pct(f.leads ?? 0, f.quotes)} of quotes</small> : null}</> }, { k: 'Offers sent', v: f.offers ?? 0 }, { k: 'Accepted', v: <>{f.accepted ?? 0}{f.offers ? <small>{pct(f.accepted ?? 0, f.offers)} of offers</small> : null}</> }]} />
      <Tiles title="From device to payout" items={[{ k: 'Received', v: f.received ?? 0 }, { k: 'Paid', v: f.paid ?? 0 }, { k: 'Paid to sellers', v: exact(d.paid_cents) }, { k: 'Returned', v: f.returned ?? 0 }]} />
      <Tiles title="Speed and accuracy" items={[{ k: 'Average first reply', v: d.avg_first_reply_minutes === null ? 'No data yet' : `${d.avg_first_reply_minutes} min` }, { k: 'Average days from accepted to paid', v: d.avg_days_to_payout === null ? 'No data yet' : d.avg_days_to_payout },
        { k: 'Graded differently from the description', v: d.regrade_rate_pct === null ? 'No data yet' : `${d.regrade_rate_pct}%` }, { k: 'Offers expired', v: f.expired ?? 0, warn: (f.expired ?? 0) > 0 }]} />
      <Tiles title="Who answered in the chats, last 30 days" items={[{ k: 'Price table', v: chats.price_table }, { k: 'FAQ', v: chats.faq + chats.ai }, { k: 'Staff', v: chats.staff }]} />
      <Card title="By person"><Table caption="By person" list={{ tools: false }} rows={d.by_person} empty="No offers in this period." cols={[{ head: 'Person', cell: (r) => r.name }, { head: 'Offers', num: true, cell: (r) => r.offers }, { head: 'Accepted', num: true, cell: (r) => r.accepted }, { head: 'Paid out', num: true, cell: (r) => exact(r.paid_cents) }]} /></Card>
      <Card title="By source"><Table caption="By source" list={{ tools: false }} rows={d.by_source} empty="No leads in this period." cols={[{ head: 'Source', cell: (r) => sourceName(r.source) }, { head: 'Leads', num: true, cell: (r) => r.leads }, { head: 'Accepted', num: true, cell: (r) => r.accepted }, { head: 'Rate', num: true, cell: (r) => pct(r.accepted, r.leads) }]} /></Card>
    </>
  );
}
