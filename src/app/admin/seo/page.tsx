import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';

interface Seo { sitemap_urls: number; models_priced: number; models_total: number; places: number; carrier: Array<{ province: string; days_min: number; days_max: number; confirmed: boolean; region_on: boolean }>; indexnow: { waiting: number; sent_24h: number }; gsc_connected: boolean | null; redirects: Array<{ from: string; to: string }> }
export default async function SeoAdmin() {
  await requireAdmin('/admin/seo');
  const d = await ask<Seo>('admin_read', 'seo_admin');
  return (
    <>
      <Head title="Search" purpose="Which pages search engines may index. A page is listed only with a current offer price; a place page also needs a local signal. Switches are in Settings, Search." />
      <Tiles items={[{ k: 'Pages in the sitemap', v: d.sitemap_urls }, { k: 'Models with a current price', v: `${d.models_priced} of ${d.models_total}`, warn: d.models_priced < d.models_total }, { k: 'Places loaded', v: d.places }, { k: 'IndexNow waiting', v: d.indexnow.waiting }, { k: 'IndexNow sent, 24 hours', v: d.indexnow.sent_24h }]} />
      <Card title="Search Console">{d.gsc_connected ? <Badge tone="ok">connected</Badge> : <p className="pm">Not connected yet. The connection needs the Google account that owns the property; the daily sync and the striking-distance list start once it is connected.</p>}</Card>
      <Card title="Shipping days by province" warn={d.carrier.some((c) => !c.confirmed)}>
        <p className="pm" style={{ marginBottom: '.5rem' }}>Place pages show these days. Until a person confirms them against the carrier, place pages stay out of search (they still work for visitors and say "an estimate").</p>
        {d.carrier.map((c) => <ActForm key={c.province} call="admin_do" name="carrier_days_set" hidden={{ province: c.province }} label="Save" inline done="Saved.">
          <b>{c.province}</b><label className="pl" htmlFor={`min-${c.province}`}>From</label><input id={`min-${c.province}`} name="n:days_min" className="pi" style={{ width: '4rem' }} defaultValue={c.days_min} />
          <label className="pl" htmlFor={`max-${c.province}`}>to</label><input id={`max-${c.province}`} name="n:days_max" className="pi" style={{ width: '4rem' }} defaultValue={c.days_max} /><span className="pm">business days</span>
          <label className="pm"><input type="checkbox" name="b:confirmed" defaultChecked={c.confirmed} /> I confirmed these with the carrier</label></ActForm>)}
      </Card>
      <Card title="Redirects"><Table caption="Redirects" rows={d.redirects} empty="No redirects. Add one when an address moves." cols={[{ head: 'From', cell: (r) => r.from }, { head: 'To', cell: (r) => r.to }]} />
        <ActForm call="admin_do" name="redirect_save" label="Add redirect" inline done="Saved."><label className="pl" htmlFor="r-from">From</label><input id="r-from" name="from" className="pi" placeholder="/old-page" /><label className="pl" htmlFor="r-to">To</label><input id="r-to" name="to" className="pi" placeholder="/devices" /></ActForm></Card>
    </>
  );
}
