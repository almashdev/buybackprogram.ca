import { ActForm } from '@/features/portal/Act';
import { Card, Head, Table, Tiles } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';
import { howto, howtos } from '@/server/howto';
import { SearchConsole, type Gsc } from '@/features/portal/SearchConsole';
import { gridCounts } from '@/server/grid';

interface Seo { sitemap_urls: number; models_priced: number; models_total: number; places: number; carrier: Array<{ province: string; days_min: number; days_max: number; confirmed: boolean; region_on: boolean }>; indexnow: { waiting: number; sent_24h: number }; gsc_connected: boolean | null; redirects: Array<{ from: string; to: string }> }
export default async function SeoAdmin({ searchParams }: { searchParams: Promise<{ gsc?: string }> }) {
  await requireAdmin('/admin/seo');
  const q = await searchParams;
  const [d, g, drafts, grid] = await Promise.all([ask<Seo>('admin_read', 'seo_admin'), ask<Gsc>('admin_read', 'gsc_view'), ask<{ waiting: Array<{ id: string; kind: string; target: string; body: string; source: string }>; queued: number; models_without: number }>('admin_read', 'seo_drafts_list'), gridCounts().catch(() => null)]);
  return (
    <>
      <Head title="Search" purpose="Which pages search engines may index. A page is listed only with a current offer price; a place page also needs a local signal. Switches are in Settings, Search." />
      <Tiles items={[{ k: 'Pages in the sitemap', v: d.sitemap_urls }, { k: 'Models with a current price', v: `${d.models_priced} of ${d.models_total}`, warn: d.models_priced < d.models_total }, { k: 'Places loaded', v: d.places }, { k: 'IndexNow waiting', v: d.indexnow.waiting }, { k: 'IndexNow sent, 24 hours', v: d.indexnow.sent_24h }]} />
      <Card title="Page openings"><p className="pm" style={{ marginBottom: '.5rem' }}>An opening paragraph for each model page, written from our own prices and terms. The assistant drafts it inside its daily allowance (or it is put together from the figures); nothing shows on a page until you approve it. {drafts.models_without} model pages have no opening; {drafts.queued} are being written.</p>
        <ActForm call="admin_do" name="seo_draft_queue" label="Draft openings for model pages without one" done="Queued. Drafts appear here within 15 minutes." />
        <Table caption="Openings waiting for you" rows={drafts.waiting} empty="Nothing waiting." cols={[{ head: 'Page', cell: (x) => x.kind === 'model_intro' ? `/worth/${x.target}` : x.target },
          { head: 'Opening', cell: (x) => <ActForm call="admin_do" name="seo_draft_decide" hidden={{ id: x.id, 'b:approve': 'true' }} label="Approve" done="On the page.">
            <label className="sr-only" htmlFor={`sd-${x.id}`}>Opening</label><textarea id={`sd-${x.id}`} name="body" className="pi" rows={3} maxLength={700} defaultValue={x.body} /></ActForm> },
          { head: '', cell: (x) => <ActForm call="admin_do" name="seo_draft_decide" hidden={{ id: x.id, 'b:approve': 'false' }} label="Reject" inline done="Rejected." /> }]} /></Card>
      {grid ? <Card title="Grid pages"><p className="pm">{grid.indexed.toLocaleString('en-CA')} grid pages are in the sitemaps. The address rules can serve {grid.total.toLocaleString('en-CA')} pages: {grid.bases.toLocaleString('en-CA')} model, storage and condition pages, in {grid.places.toLocaleString('en-CA')} places, for each use case and each way of asking (sell, trade in, cash for). Pages for a place we do not buy from yet say coming soon and stay out of search.</p></Card> : null}
      <SearchConsole gsc={g} saved={q.gsc} />
      <Card title="Shipping days by province" warn={d.carrier.some((c) => !c.confirmed)}>
        <p className="pm" style={{ marginBottom: '.5rem' }}>Place pages show these days. Until a person confirms them against the carrier, place pages stay out of search (they still work for visitors and say "an estimate").</p>
        {d.carrier.map((c) => <ActForm key={c.province} call="admin_do" name="carrier_days_set" hidden={{ province: c.province }} label="Save" inline done="Saved.">
          <b>{c.province}</b><label className="pl" htmlFor={`min-${c.province}`}>From</label><input id={`min-${c.province}`} name="n:days_min" className="pi" style={{ width: '4rem' }} defaultValue={c.days_min} />
          <label className="pl" htmlFor={`max-${c.province}`}>to</label><input id={`max-${c.province}`} name="n:days_max" className="pi" style={{ width: '4rem' }} defaultValue={c.days_max} /><span className="pm">business days</span>
          <label className="pm"><input type="checkbox" name="b:confirmed" defaultChecked={c.confirmed} /> I confirmed these with the carrier</label></ActForm>)}
      </Card>
      <Card title="Redirects"><Table caption="Redirects" rows={d.redirects} empty="No redirects. Add one when an address moves." cols={[{ head: 'From', cell: (r) => r.from }, { head: 'To', cell: (r) => r.to }]} />
        <ActForm call="admin_do" name="redirect_save" label="Add redirect" inline done="Saved."><label className="pl" htmlFor="r-from">From</label><input id="r-from" name="from" className="pi" placeholder="/old-page" /><label className="pl" htmlFor="r-to">To</label><input id="r-to" name="to" className="pi" placeholder="/devices" /></ActForm></Card>
      <GuidesCard />
    </>
  );
}

/** The how-to guides (BB8): each is hand-written and checked on the current software; edit the words here. */
async function GuidesCard() {
  const list = await howtos();
  const full = await Promise.all(list.map((g) => howto(g.slug)));
  return <Card title="Guides"><p className="pm" style={{ marginBottom: '.5rem' }}>Title 20 to 60 characters, summary 70 to 160, text 400 or more (## for a heading, 1. for a step, **bold** for a button name). Saving dates the guide today and tells search engines.</p>
    {full.map((g) => g ? <details key={g.slug} style={{ borderTop: '1px solid var(--p-line)', padding: '.5rem 0' }}><summary className="pl" style={{ cursor: 'pointer' }}>{g.title}</summary>
      <ActForm call="admin_do" name="howto_save" hidden={{ slug: g.slug }} label="Save the guide" done="Saved.">
        <label className="pl" htmlFor={`gt-${g.slug}`}>Title</label><input id={`gt-${g.slug}`} name="title" className="pi" defaultValue={g.title} maxLength={60} />
        <label className="pl" htmlFor={`gs-${g.slug}`}>Summary</label><input id={`gs-${g.slug}`} name="summary" className="pi" defaultValue={g.summary} maxLength={160} />
        <label className="pl" htmlFor={`gm-${g.slug}`}>Minutes it takes</label><input id={`gm-${g.slug}`} name="minutes" className="pi" defaultValue={String(g.minutes)} style={{ width: '6rem' }} />
        <label className="pl" htmlFor={`gb-${g.slug}`}>Text</label><textarea id={`gb-${g.slug}`} name="body_md" rows={12} className="pi" defaultValue={g.body_md} />
      </ActForm></details> : null)}</Card>;
}
