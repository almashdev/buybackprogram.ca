import Link from 'next/link';
import '@almash/kit/live-map/live-map.css';
import { SOUTHERN_ONTARIO } from '@almash/kit/live-map';
import { LiveMap } from '@almash/kit/live-map/LiveMap';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, when } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { liveMap } from '@/server/live-map';
import { ask, requireSales } from '@/server/staff';

interface Lead { id: string; name: string | null; owner_id: string | null; mine: boolean; status: string }
interface V { sid: string; vid: string; city: string | null; region: string | null; country: string | null; path: string | null; level: 'cold' | 'warm' | 'hot'; score: number; last_at: string; models: Array<{ slug: string; name: string }>; lead: Lead | null }

// Live map (Sales and Admin, REQ-112): the shared street map, and under it what each recent visitor looked at, how interested they are and
// one click to take their lead, which the map does not say.
export default async function LiveMapPage() {
  const me = await requireSales('/staff/live-map');
  const [first, d] = await Promise.all([settle(liveMap.read({ id: me.id, aal: me.aal, role: me.role }), null, 'live_map'), ask<{ visitors: V[]; minutes: number }>('staff_read', 'live_map', { list: true })]);
  return (
    <>
      <Head title="Live map" />
      <LiveMap endpoint="/api/staff/live-map" initial={first} home={SOUTHERN_ONTARIO} words={{ title: 'Visitors, leads and sales', area: 'Ontario', order: 'Sale', leads: 'Leads and sales' }} />
      <Card title={`What they looked at, last ${d.minutes} minutes`}><Table caption="What recent visitors looked at" rows={d.visitors} empty="No visitor in the last few minutes." cols={[
        { head: 'Where', cell: (v) => [v.city, v.region, v.country !== 'CA' ? v.country : null].filter(Boolean).join(', ') || 'Not known' },
        { head: 'Looked at', cell: (v) => v.models.length ? v.models.map((m) => <Link key={m.slug} href={`/worth/${m.slug}`} style={{ marginRight: '.5rem' }}>{m.name}</Link>) : <span className="pm">{v.path ?? 'Not known'}</span> },
        { head: 'Intent', cell: (v) => <Badge tone={v.level === 'hot' ? 'hot' : v.level === 'warm' ? 'warm' : 'muted'}>{v.level} {v.score}</Badge> },
        { head: 'Last page', cell: (v) => when(v.last_at) },
        { head: 'Do', cell: (v) => !v.lead ? <Link href={`/staff/visitors?vid=${v.vid}`}>History</Link>
          : v.lead.owner_id === null && v.lead.status === 'new' ? <ActForm call="staff_do" name="lead_claim" hidden={{ id: v.lead.id }} label={"Take the lead"} inline go={`/staff/leads/${v.lead.id}`} />
          : <Link href={`/staff/leads/${v.lead.id}`}>{v.lead.mine ? 'Your lead' : 'Lead'}</Link> },
      ]} /></Card>
    </>
  );
}
