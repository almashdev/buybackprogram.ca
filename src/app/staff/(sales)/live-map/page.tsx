import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface Lead { id: string; name: string | null; owner_id: string | null; mine: boolean; status: string }
interface V { sid: string; vid: string; city: string | null; region: string | null; country: string | null; lat: number | null; lng: number | null; path: string | null; pages: number; level: 'cold' | 'warm' | 'hot'; score: number; last_at: string; models: Array<{ slug: string; name: string; views: number }>; lead: Lead | null }
interface Map { visitors: V[]; places: Array<{ name: string; lat: number; lng: number; pop: number }>; dots: Array<[number, number]> }
// The frame: southern Ontario and Quebec to the Prairies' edge, where nearly every seller is. Anyone outside is listed.
const B = { w: -96, e: -73, s: 41.5, n: 50.5 }, W = 920, H = 460;
const x = (lng: number) => ((lng - B.w) / (B.e - B.w)) * W, y = (lat: number) => ((B.n - lat) / (B.n - B.s)) * H;
const inFrame = (v: V) => v.lat !== null && v.lng !== null && v.lat >= B.s && v.lat <= B.n && v.lng >= B.w && v.lng <= B.e;
const TONE = { hot: '#F59E0B', warm: '#FCD34D', cold: '#7DD3FC' } as const;

// Live map (Sales and Admin): who is on the site now and roughly where (the city, never an address), what they looked
// at, and one click to take a visitor's lead. Always dark, so it can stay open on a wall screen.
export default async function LiveMap() {
  await requireSales('/staff/live-map');
  const d = await ask<Map>('staff_read', 'live_map');
  const out = d.visitors.filter((v) => !inFrame(v));
  return (
    <>
      <Head title="Live map" purpose={`${d.visitors.length} on the site now. Each dot is a visitor's city as their connection reports it, never an address. Hot visitors are amber.`} />
      <section className="pc" style={{ background: '#0F1B2D', borderColor: '#0F1B2D', color: '#E5E7EB' }} aria-label="Map of visitors now">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Map with ${d.visitors.length - out.length} visitors in Ontario and nearby`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          {d.dots.map(([la, ln], i) => <circle key={i} cx={x(ln)} cy={y(la)} r={1.6} fill="#334155" />)}
          {d.places.map((p) => <text key={p.name} x={x(p.lng) + 4} y={y(p.lat) - 4} fill="#64748B" fontSize={11}>{p.name}</text>)}
          {d.visitors.filter(inFrame).map((v) => <g key={v.sid}><circle cx={x(v.lng!)} cy={y(v.lat!)} r={v.level === 'hot' ? 9 : 7} fill={TONE[v.level]} fillOpacity={0.85} stroke="#0F1B2D" strokeWidth={2}>
            <title>{`${v.city ?? 'Unknown city'}: ${v.pages} pages${v.models.length ? `, looked at ${v.models.map((m) => m.name).join(', ')}` : ''}`}</title></circle></g>)}
        </svg>
        <p style={{ fontSize: '.8rem', marginTop: '.5rem', color: '#94A3B8' }}>Amber: hot. Yellow: warm. Blue: just looking. Grey dots are the towns we serve.</p>
      </section>
      <Card title="Visitors now"><Table caption="Visitors now" rows={d.visitors} empty="Nobody is on the site right now." cols={[
        { head: 'Where', cell: (v) => [v.city, v.region, v.country !== 'CA' ? v.country : null].filter(Boolean).join(', ') || 'Not known' },
        { head: 'Looked at', cell: (v) => v.models.length ? v.models.map((m) => <Link key={m.slug} href={`/worth/${m.slug}`} style={{ marginRight: '.5rem' }}>{m.name}</Link>) : <span className="pm">{v.path ?? ''}</span> },
        { head: 'Intent', cell: (v) => <Badge tone={v.level === 'hot' ? 'hot' : v.level === 'warm' ? 'warm' : 'muted'}>{v.level} {v.score}</Badge> },
        { head: 'Last page', cell: (v) => when(v.last_at) },
        { head: 'Do', cell: (v) => !v.lead ? <Link href={`/staff/visitors?vid=${v.vid}`}>History</Link>
          : v.lead.owner_id === null && v.lead.status === 'new' ? <ActForm call="staff_do" name="lead_claim" hidden={{ id: v.lead.id }} label={`Take ${v.lead.name ?? 'the'} lead`} inline go={`/staff/leads/${v.lead.id}`} />
          : <Link href={`/staff/leads/${v.lead.id}`}>{v.lead.mine ? 'Your lead' : 'Lead'}</Link> },
      ]} /></Card>
      {out.length ? <p className="pm">{out.length} visitor{out.length === 1 ? ' is' : 's are'} outside the map frame; they are in the list above.</p> : null}
    </>
  );
}
