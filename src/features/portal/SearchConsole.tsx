import { stop } from '@/lib/dates';
import { ActForm } from '@/features/portal/Act';
import { rewriteReasonText } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { Badge, Card, Table, when } from './ui';

export interface Gsc {
  link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }>
}
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };

// Search Console for the Admin: figures read once a day by the site itself, index coverage and the pages worth writing again.
export function SearchConsole({ gsc, saved }: { gsc: Gsc; saved?: string }) {
  const connected = gsc.link.status === 'connected';
  const keys = !!gscConfig().keys;
  return (
    <>
      {saved === 'ok' && <p role="status" className="pm">Google Search Console is connected. The first figures arrive within a day.</p>}
      {saved && saved !== 'ok' && <p role="alert" className="pf__err">{saved === 'scope' ? 'Google did not get permission to read Search Console. Connect again and leave the Search Console box ticked.' : saved === 'vault' ? 'The token could not be stored. The database vault is not available.' : 'Google did not finish the connection. Try again.'}</p>}
      <Card title="Search Console">
        {connected ? (
          <>
            <p><Badge tone="ok">connected</Badge> {gsc.link.property ?? 'Property not picked yet'}, as {gsc.link.account_email ?? 'a Google account'}.</p>
            <p className="pm">{gsc.link.clicks.toLocaleString('en-CA')} clicks, {gsc.link.impressions.toLocaleString('en-CA')} shown, click rate {pct(gsc.link.ctr) || '0%'}, average position {pos(gsc.link.position) || 'none'}.
              {gsc.link.last_sync_at ? ` Last read ${when(gsc.link.last_sync_at)}, for ${gsc.link.window_start} to ${gsc.link.window_end}.` : ' Not read yet: the first read happens within an hour.'}{gsc.link.sitemap_at ? ` Sitemap sent ${stop(when(gsc.link.sitemap_at))}` : ''}</p>
            {gsc.link.last_error && <p className="pf__err">{gsc.link.last_error}</p>}
            <ActForm call="admin_do" name="gsc_disconnect" label="Disconnect Google" done="Google is disconnected." />
          </>
        ) : (
          <>
            <p className="pm">{gsc.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected yet. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</p>
            {gsc.link.last_error && <p className="pf__err">{gsc.link.last_error}</p>}
            {keys && gsc.vault && <form action="/admin/seo/connect" method="post"><button className="pb pb--primary">Connect Google Search Console</button></form>}
            {!keys && <p className="pm">Owner step: add the Google client id and secret to the server (the same ones as Sign in with Google). The Connect button appears here after that.</p>}
            {keys && !gsc.vault && <p className="pm">The database vault is not available here, so the token cannot be stored. It is available on the Almash server.</p>}
          </>)}
      </Card>
      {connected && (
        <>
          <Card title="Index coverage">
            {Object.keys(gsc.coverage).length === 0 ? <p className="pm">No page inspected yet. A few pages are inspected each day.</p> : <p className="pm">{Object.entries(gsc.coverage).map(([b, n]) => `${n} ${BUCKET[b] ?? b}`).join(', ')}.</p>}
            <Table caption="Pages Google has not indexed" rows={gsc.not_indexed} empty="" cols={[{ head: 'Page', cell: (p) => p.path }, { head: 'Google says', cell: (p) => p.state }, { head: 'Checked', cell: (p) => when(p.inspected_at) }]} />
          </Card>
          <Card title="Top pages"><Table caption="Top pages" rows={gsc.pages} empty="No figures yet." cols={[{ head: 'Page', cell: (p) => p.path }, { head: 'Clicks', cell: (p) => p.clicks, num: true }, { head: 'Shown', cell: (p) => p.impressions, num: true }, { head: 'Click rate', cell: (p) => pct(p.ctr), num: true }, { head: 'Position', cell: (p) => pos(p.position), num: true }]} /></Card>
          <Card title="Top searches"><Table caption="Top searches" rows={gsc.queries} empty="No figures yet." cols={[{ head: 'Search', cell: (p) => p.query }, { head: 'Page', cell: (p) => p.page }, { head: 'Clicks', cell: (p) => p.clicks, num: true }, { head: 'Shown', cell: (p) => p.impressions, num: true }, { head: 'Position', cell: (p) => pos(p.position), num: true }]} /></Card>
          <Card title="Pages worth writing again"><Table caption="Pages worth writing again" rows={gsc.rewrite} empty="None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked." cols={[{ head: 'Page', cell: (p) => p.path }, { head: 'Why', cell: (p) => rewriteReasonText(p.reason) }, { head: 'Shown', cell: (p) => p.impressions, num: true }, { head: 'Searches', cell: (p) => p.queries.map((x) => x.query).join(', ') }]} /></Card>
        </>)}
    </>
  );
}
