import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table } from '@/features/portal/ui';
import type { StaffPageRow, StaffPagesData } from '@/features/staff-pages/model';
import { longDate } from '@/server/site';
import { ask, requireAdmin } from '@/server/staff';

const State = ({ r }: { r: StaffPageRow }) => r.taken_down ? <><Badge tone="bad">taken down</Badge> <span className="pm">{r.reason}</span></> : r.live ? <Badge tone="ok">live</Badge>
  : <Badge>{!r.handle ? 'no page yet' : r.may ? 'not published' : 'hidden: not in Sales now'}</Badge>;
const Plan = ({ r }: { r: StaffPageRow }) => <>{r.plan === 'pro' ? 'Pro' : 'Free'}{r.granted ? <span className="pm" style={{ display: 'block' }}>Included{r.last_day ? `, last day ${longDate(r.last_day)}` : ''}{r.note ? `. ${r.note}` : ''}</span> : null}</>;

// Admin: every page of Sales and its plan (REQ-115, 0110). Take a page down, include Pro at no charge, and the rules of the pages.
export default async function StaffPages() {
  await requireAdmin('/admin/staff-pages');
  const d = await ask<StaffPagesData>('admin_read', 'staff_pages'), s = d.settings, free = s.plans.find((p) => p.key === 'free')?.limits.items ?? 10;
  return (
    <>
      <Head title="Staff pages" purpose={`Each person in Sales can publish one page with today's prices and a form. A suspended person's page is hidden at once. ${d.rows.filter((r) => r.live).length} live now.`} />
      <Card title="People and their pages">
        <Table caption="Staff pages" rows={d.rows} empty="Nobody has the Sales role yet." cols={[
          { head: 'Person', cell: (r) => r.name },
          { head: 'Page', cell: (r) => <><State r={r} />{r.handle ? <span className="pm" style={{ display: 'block' }}>{r.live ? <a href={`/p/${r.handle}`} target="_blank" rel="noopener">/p/{r.handle}</a> : `/p/${r.handle}`}{r.domain ? `, ${r.domain} (${r.domain_live ? 'on' : 'off'})` : ''}</span> : null}</> },
          { head: 'Messages', num: true, cell: (r) => r.leads }, { head: 'Plan', cell: (r) => <Plan r={r} /> },
          { head: 'Change', cell: (r) => <div style={{ display: 'grid', gap: '.5rem' }}>
            {r.taken_down ? <ActForm call="admin_do" name="page_takedown" hidden={{ id: r.id, 'b:on': 'false' }} label="Allow it again" done="They can publish it again." inline /> : r.handle ? (
              <details><summary>Take down</summary><ActForm call="admin_do" name="page_takedown" hidden={{ id: r.id, 'b:on': 'true' }} label="Take the page down" variant="danger" done="Taken down. They have been told.">
                <label className="pl" htmlFor={`why-${r.id}`}>Reason (they read it)</label><input id={`why-${r.id}`} name="reason" className="pi" maxLength={300} required /></ActForm></details>) : null}
            {r.granted ? <ActForm call="admin_do" name="plan_grant_end" hidden={{ id: r.id }} label="End the included Pro" confirm="End Pro for this person? Their page goes back to the Free plan now." done="Ended." inline /> : r.may ? (
              <details><summary>Include Pro</summary><ActForm call="admin_do" name="plan_grant" hidden={{ id: r.id }} label="Include Pro at no charge" done="Pro is on.">
                <label className="pl" htmlFor={`until-${r.id}`}>Last day (empty: no end)</label><input id={`until-${r.id}`} name="until" type="date" className="pi" />
                <label className="pl" htmlFor={`note-${r.id}`}>Note for Admins (optional)</label><input id={`note-${r.id}`} name="note" className="pi" maxLength={300} /></ActForm></details>) : null}
          </div> }]} />
      </Card>
      <Card title="Rules of the pages">
        <ActForm call="admin_do" name="page_settings" label="Save the rules" variant="primary">
          <label className="pm"><input type="checkbox" name="b:on" defaultChecked={s.page.on} /> Staff pages are on</label>
          <label className="pl" htmlFor="sp-items">Devices on a Free page</label><input id="sp-items" name="items" className="pi" inputMode="numeric" defaultValue={free} style={{ width: '6rem' }} />
          <label className="pl" htmlFor="sp-days">Days a visit counts for a lead</label><input id="sp-days" name="ref_days" className="pi" inputMode="numeric" defaultValue={s.page.ref_days} style={{ width: '6rem' }} />
          <label className="pl" htmlFor="sp-res">Page addresses nobody may use, with a comma between</label><textarea id="sp-res" name="reserved" className="pi" rows={3} defaultValue={s.page.reserved.join(', ')} />
          <label className="pl" htmlFor="sp-words">Words nobody may use, with a comma between</label><textarea id="sp-words" name="blocked_words" className="pi" rows={2} defaultValue={s.page.blocked_words.join(', ')} />
          <p className="pm">Pro is never sold here: BuyBack Program takes no card payments. An Admin includes it for a person above.</p>
        </ActForm>
      </Card>
    </>
  );
}
