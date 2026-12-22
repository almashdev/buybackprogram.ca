import Link from 'next/link';
import '@almash/kit/lens/lens.css';
import { LensPanel } from '@almash/kit/lens';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface V { sid: string; vid: string; first_at: string; last_at: string; landing: string | null; path?: string | null; referrer: string | null; utm: Record<string, string>; device: string | null; pages: number; score: number; level: 'cold' | 'warm' | 'hot'; lead_id?: string | null; city?: string | null; models?: Array<{ slug: string; name: string }>; lead_open?: boolean | null }
const src = (v: V) => v.utm.source ? `${v.utm.source} / ${v.utm.medium ?? ''}` : v.referrer ? new URL(v.referrer, 'https://x.invalid').hostname : 'Direct';
const cols = [{ head: 'Last seen', cell: (v: V) => when(v.last_at) }, { head: 'Source', cell: src }, { head: 'Landing', cell: (v: V) => v.landing ?? '' }, { head: 'Now on', cell: (v: V) => v.path ?? '' }, { head: 'Device', cell: (v: V) => [v.device, v.city].filter(Boolean).join(', ') }, { head: 'Looked at', cell: (v: V) => (v.models ?? []).map((m) => m.name).join(', ') },
  { head: 'Pages', num: true, cell: (v: V) => v.pages }, { head: 'Intent', cell: (v: V) => <Badge tone={v.level === 'hot' ? 'hot' : v.level === 'warm' ? 'warm' : 'muted'}>{v.level} {v.score}</Badge> },
  { head: '', cell: (v: V) => <>{v.lead_id && v.lead_open ? <ActForm call="staff_do" name="lead_claim" hidden={{ id: v.lead_id }} label="Take the lead" inline go={`/staff/leads/${v.lead_id}`} /> : v.lead_id ? <Link href={`/staff/leads/${v.lead_id}`}>Lead</Link> : null} <Link href={`/staff/visitors?vid=${v.vid}`}>History</Link></> }];
export default async function Visitors({ searchParams }: { searchParams: Promise<{ vid?: string }> }) {
  const staff = await requireSales();
  const vid = (await searchParams).vid;
  const [d, hist] = await Promise.all([ask<{ live: V[]; recent: V[]; today: number }>('staff_read', 'visitors_live'), vid && /^[A-Za-z0-9-]{8,64}$/.test(vid) ? ask<Array<{ at: string; kind: string; path: string; detail: Record<string, string> }>>('staff_read', 'visitor_history', { vid }) : null]);
  return (
    <>
      <Head title="Live visitors" purpose={`Who is on the site now, where they came from and how interested they look. ${d.today} visits today. Counted by the site itself; no outside tracker.`} />
      {hist ? <Card title="Visitor history"><Table caption="Visitor history" rows={hist} empty="No history for this visitor." cols={[{ head: 'When', cell: (h) => when(h.at) }, { head: 'What', cell: (h) => h.kind.replace(/_/g, ' ') }, { head: 'Page', cell: (h) => h.path }, { head: 'Detail', cell: (h) => Object.entries(h.detail).map(([k, v]) => `${k}: ${v}`).join(', ') }]} /></Card> : null}
      <Card title="On the site now"><Table caption="Live visitors" rows={d.live} cols={cols} empty="Nobody is on the site right now." /></Card>
      <Card title="Recent visits"><Table caption="Recent visits" rows={d.recent} cols={cols} empty="No visits yet." /></Card>
      <Card title="Lens"><LensPanel admin={staff.role === 'admin'} /></Card>
    </>
  );
}
