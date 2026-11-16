import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, cad, when } from '@/features/portal/ui';
import { env } from '@/lib/env';
import { ask, requireAdmin } from '@/server/staff';

interface V {
  events: Array<{ id: string; slug: string; title: string; starts_at: string; ends_at: string; town: string; status: string }>;
  videos: Array<{ id: string; title: string; seconds: number; caption: string; cover_text: string; status: string; error: string | null; script: Array<{ s: number; text: string }>; publish_at: string | null }>;
  next_slot: string | null; scenes: Array<{ slug: string; label: string }>; models: Array<{ slug: string; name: string }>;
  photos: Array<{ id: string; label: string; source: string; status: string; error: string | null }>;
  imports: Array<{ id: string; folder_id: string; status: string; found: number; added: number; error: string | null; created_at: string }>;
  ads: Array<{ id: string; code: string; channel: string; kind: string; headline: string; daily_cents: number; status: string; paused_reason: string | null; spend7: number; leads7: number }>;
  ads_rules: { cap: number; max_per_lead: number; rise_pct: number };
  directories: Array<{ slug: string; name: string; url: string; kind: string; status: string; listing_url: string | null; note: string | null }>;
  channels: Array<{ id: string; name: string; token: string; format: string; active: boolean; pulls: number; last_pull_at: string | null }>;
  answers: Record<string, string>;
}
const tone = (s: string) => (['approved', 'posted', 'published', 'active', 'live', 'done'].includes(s) ? 'ok' : ['failed', 'rejected', 'cancelled'].includes(s) ? 'bad' : s === 'paused' ? 'warm' : 'muted') as 'ok' | 'bad' | 'warm' | 'muted';
const Models = ({ id, list }: { id: string; list: V['models'] }) => <select id={id} name="model" className="pi">{list.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select>;

// Marketing, for Admin: events, short videos, marketing photos and Drive imports, advertising, directories and feeds.
// Everything made by a model waits for an Admin to approve it; every amount is our own price table.
export default async function Marketing() {
  await requireAdmin('/admin/marketing');
  const d = await ask<V>('admin_read', 'marketing_view');
  return (
    <>
      <Head title="Marketing" purpose="Events, short videos, marketing photos, advertising and directory listings. Videos and photos are made from our own prices and wait for your approval." />

      <Card title="Events"><p className="pm" style={{ marginBottom: '.5rem' }}>A trade-in day or a drive at a school or office. Published events show on <Link href="/events">/events</Link> until they end.</p>
        <ActForm call="admin_do" name="event_save" label="Save the event (as a draft)" done="Saved. Publish it below.">
          <label className="pl" htmlFor="ev-t">Title</label><input id="ev-t" name="title" className="pi" maxLength={90} required placeholder="Back to school trade-in day" />
          <label className="pl" htmlFor="ev-s">Page address</label><input id="ev-s" name="slug" className="pi" maxLength={60} required placeholder="back-to-school-toronto" />
          <label className="pl" htmlFor="ev-u">Summary (one or two sentences)</label><textarea id="ev-u" name="summary" className="pi" rows={2} maxLength={300} required />
          <label className="pl" htmlFor="ev-b">More detail (optional)</label><textarea id="ev-b" name="body" className="pi" rows={3} maxLength={4000} />
          <label className="pl" htmlFor="ev-a">Starts (Toronto time)</label><input id="ev-a" name="starts_at" type="datetime-local" className="pi" required />
          <label className="pl" htmlFor="ev-z">Ends</label><input id="ev-z" name="ends_at" type="datetime-local" className="pi" required />
          <label className="pl" htmlFor="ev-p">Place</label><input id="ev-p" name="place_name" className="pi" maxLength={120} required />
          <label className="pl" htmlFor="ev-d">Street address</label><input id="ev-d" name="address" className="pi" maxLength={200} required />
          <label className="pl" htmlFor="ev-w">Town</label><input id="ev-w" name="town" className="pi" maxLength={60} required /></ActForm>
        <Table caption="Events" rows={d.events} empty="No events yet." cols={[{ head: 'Event', cell: (e) => <Link href={`/events/${e.slug}`}>{e.title}</Link> }, { head: 'When', cell: (e) => when(e.starts_at) }, { head: 'Town', cell: (e) => e.town },
          { head: 'State', cell: (e) => <Badge tone={tone(e.status)}>{e.status}</Badge> },
          { head: '', cell: (e) => <>{e.status !== 'published' ? <ActForm call="admin_do" name="event_status" hidden={{ id: e.id, status: 'published' }} label="Publish" inline done="Published." /> : null}
            {e.status !== 'cancelled' ? <ActForm call="admin_do" name="event_status" hidden={{ id: e.id, status: 'cancelled' }} label="Cancel" inline confirm="Cancel this event? Its page stops showing." done="Cancelled." /> : null}</> }]} /></Card>

      <Card title="Short videos"><p className="pm" style={{ marginBottom: '.5rem' }}>A vertical video for a model from today&apos;s price table: the hook, the top and lowest price, the steps and the ask. Once rendered, schedule it into the next free slot{d.next_slot ? ` (next: ${when(d.next_slot)})` : ''}. Slots are in Settings, media.</p>
        <ActForm call="admin_do" name="video_draft" label="Make the video" done="Queued for rendering.">
          <label className="pl" htmlFor="vd-m">Model</label><Models id="vd-m" list={d.models} />
          <label className="pl" htmlFor="vd-s">Length</label><select id="vd-s" name="seconds" className="pi" defaultValue="20">{[15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></ActForm>
        <Table caption="Videos" rows={d.videos} empty="No videos yet." cols={[{ head: 'Video', cell: (v) => <>{v.title}<br /><span className="pm">{v.script.map((l) => l.text).join(' / ')}</span></> }, { head: 'Cover', cell: (v) => v.cover_text },
          { head: 'State', cell: (v) => <><Badge tone={tone(v.status)}>{v.status}</Badge>{v.publish_at ? <span className="pm"> {when(v.publish_at)}</span> : null}{v.error ? <span className="pm"> {v.error}</span> : null}</> },
          { head: '', cell: (v) => <>{v.status === 'ready' ? <ActForm call="admin_do" name="video_schedule" hidden={{ id: v.id }} label="Schedule" inline done="Scheduled." /> : null}
            {['queued', 'ready', 'scheduled', 'failed'].includes(v.status) ? <ActForm call="admin_do" name="video_cancel" hidden={{ id: v.id }} label="Cancel" inline done="Cancelled." /> : null}</> }]} /></Card>

      <Card title="Marketing photos"><p className="pm" style={{ marginBottom: '.5rem' }}>A model in a scene, made by the image model, or photos from a shared Google Drive folder. Approve a photo before it is used; approved photos have a public link for posts.</p>
        <ActForm call="admin_do" name="marketing_photo_queue" label="Make the photo" inline done="Queued.">
          <label className="pl" htmlFor="mp-m">Model</label><Models id="mp-m" list={d.models} />
          <label className="pl" htmlFor="mp-s">Scene</label><select id="mp-s" name="scene" className="pi">{d.scenes.map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}</select></ActForm>
        <ActForm call="admin_do" name="drive_import_start" label="Import the folder" inline done="Queued. The photos appear below for approval.">
          <label className="pl" htmlFor="di-f">Shared Google Drive folder link</label><input id="di-f" name="folder" className="pi" placeholder="https://drive.google.com/drive/folders/..." /></ActForm>
        {d.imports.length ? <p className="pm">Imports: {d.imports.map((i) => `${when(i.created_at)} ${i.status}${i.status === 'done' ? `, ${i.added} of ${i.found} added` : ''}${i.error ? ` (${i.error})` : ''}`).join('; ')}</p> : null}
        <Table caption="Marketing photos" rows={d.photos} empty="No photos yet." cols={[{ head: 'Photo', cell: (p) => p.status === 'approved' ? <a href={`/media/${p.id}`} target="_blank" rel="noopener">{p.label}</a> : p.label }, { head: 'From', cell: (p) => p.source },
          { head: 'State', cell: (p) => <><Badge tone={tone(p.status)}>{p.status}</Badge>{p.error ? <span className="pm"> {p.error}</span> : null}</> },
          { head: '', cell: (p) => p.status === 'done' ? <><a href={`/media/${p.id}?check=1`} target="_blank" rel="noopener">see it</a> <ActForm call="admin_do" name="marketing_photo_decide" hidden={{ id: p.id, approve: 'true' }} label="Approve" inline done="Approved." /><ActForm call="admin_do" name="marketing_photo_decide" hidden={{ id: p.id, approve: 'false' }} label="Reject" inline done="Rejected." /></> : null }]} /></Card>

      <Card title="Advertising"><Kv rows={[['Most all campaigns spend in a day', cad(d.ads_rules.cap)], ['Pause above this cost per lead (7 days)', cad(d.ads_rules.max_per_lead)], ['Draft a campaign when a model\'s top price rises by', `${d.ads_rules.rise_pct}%`]]} />
        <p className="pm" style={{ margin: '.5rem 0' }}>Each ad links to our page with its campaign tag, so its leads are counted here. The daily job pauses a campaign that costs too much per lead and stops everything at the daily cap. Rules are in Settings, ads; nothing is spent until the ad account keys are set on the server.</p>
        <ActForm call="admin_do" name="ad_save" label="Save the campaign (as a draft)" done="Saved. Start it below.">
          <label className="pl" htmlFor="ad-c">Channel</label><select id="ad-c" name="channel" className="pi"><option value="google">Google</option><option value="meta">Facebook and Instagram</option></select>
          <label className="pl" htmlFor="ad-k">Kind</label><select id="ad-k" name="kind" className="pi"><option value="model">One model</option><option value="brand">BuyBack Program</option><option value="business">Business sellers</option></select>
          <label className="pl" htmlFor="ad-m">Model (for one model)</label><Models id="ad-m" list={d.models} />
          <label className="pl" htmlFor="ad-h">Headline</label><input id="ad-h" name="headline" className="pi" maxLength={90} required />
          <label className="pl" htmlFor="ad-b">Text</label><textarea id="ad-b" name="body" className="pi" rows={2} maxLength={300} required />
          <label className="pl" htmlFor="ad-d">Daily budget in dollars</label><input id="ad-d" name="$:daily_cents" className="pi" style={{ width: '6rem' }} required /></ActForm>
        <Table caption="Campaigns" rows={d.ads} empty="No campaigns yet." cols={[{ head: 'Campaign', cell: (a) => <>{a.headline}<br /><span className="pm">{a.channel}, {a.kind}, tag {a.code}</span></> }, { head: 'A day', num: true, cell: (a) => cad(a.daily_cents) },
          { head: 'Spent, 7 days', num: true, cell: (a) => cad(a.spend7) }, { head: 'Leads, 7 days', num: true, cell: (a) => a.leads7 },
          { head: 'State', cell: (a) => <><Badge tone={tone(a.status)}>{a.status}</Badge>{a.paused_reason ? <span className="pm"> {a.paused_reason}</span> : null}</> },
          { head: '', cell: (a) => <>{a.status !== 'active' ? <ActForm call="admin_do" name="ad_status" hidden={{ id: a.id, status: 'active' }} label="Start" inline done="Started." /> : <ActForm call="admin_do" name="ad_status" hidden={{ id: a.id, status: 'paused' }} label="Pause" inline done="Paused." />}
            <ActForm call="admin_do" name="ad_status" hidden={{ id: a.id, status: 'ended' }} label="End" inline confirm="End this campaign?" done="Ended." /></> }]} /></Card>

      <Card title="Directories and listings"><p className="pm" style={{ marginBottom: '.5rem' }}>Sign up once on each, with the same answers below (name, address, phone and website must match everywhere). Mark each one as you go.</p>
        <Kv rows={Object.entries(d.answers).map(([k, v]) => [k.charAt(0).toUpperCase() + k.slice(1), v] as [string, string])} />
        <Table caption="Directories" rows={d.directories} cols={[{ head: 'Directory', cell: (x) => <a href={x.url} target="_blank" rel="noopener noreferrer">{x.name}</a> }, { head: 'Kind', cell: (x) => x.kind },
          { head: 'State', cell: (x) => <>{<Badge tone={tone(x.status)}>{x.status.replace('_', ' ')}</Badge>}{x.listing_url ? <> <a href={x.listing_url} target="_blank" rel="noopener noreferrer">our listing</a></> : null}</> },
          { head: 'Change', cell: (x) => <ActForm call="admin_do" name="directory_set" hidden={{ slug: x.slug }} label="Save" inline done="Saved.">
            <label className="sr-only" htmlFor={`dr-s-${x.slug}`}>Status</label><select id={`dr-s-${x.slug}`} name="status" className="pi" defaultValue={x.status}><option value="to_do">to do</option><option value="submitted">submitted</option><option value="live">live</option><option value="not_used">not used</option></select>
            <label className="sr-only" htmlFor={`dr-l-${x.slug}`}>Listing link</label><input id={`dr-l-${x.slug}`} name="listing_url" className="pi" defaultValue={x.listing_url ?? ''} placeholder="https://" /></ActForm> }]} />
        <p className="pl" style={{ marginTop: '1rem' }}>Price feeds for partner sites and directories</p>
        <ActForm call="admin_do" name="channel_add" label="Add a feed" inline done="Added.">
          <label className="pl" htmlFor="ch-n">Who it is for</label><input id="ch-n" name="name" className="pi" maxLength={80} />
          <label className="pl" htmlFor="ch-f">Format</label><select id="ch-f" name="format" className="pi"><option value="json">JSON</option><option value="csv">CSV</option></select></ActForm>
        <Table caption="Feeds" rows={d.channels} empty="No feeds yet." cols={[{ head: 'Feed', cell: (c) => <>{c.name}<br /><span className="pm">{env.appUrl}/api/feeds/{c.token}</span></> }, { head: 'Pulls', num: true, cell: (c) => c.pulls },
          { head: 'Last pulled', cell: (c) => (c.last_pull_at ? when(c.last_pull_at) : 'never') }, { head: '', cell: (c) => c.active ? <ActForm call="admin_do" name="channel_off" hidden={{ id: c.id }} label="Turn off" inline confirm="Turn this feed off? Its link stops working." done="Off." /> : 'off' }]} /></Card>
    </>
  );
}
