import { ActForm } from '@/features/portal/Act';
import { Decide } from '@/features/guide-upkeep/Decide';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';

interface G { sections: Array<{ id: string; portal: string; title: string; chars: number }>; rewrites: Array<{ id: string; title: string; portal: string; note: string | null; status: string; source: string | null; draft: string | null; created_at: string }>;
  shots: { current: number; due: number; failed: number; given_up: number }; problems: Array<{ path: string; section: string; status: string; attempts: number; next_try_at: string; error: string | null }> }
interface Fr { on: boolean; rows: Array<{ model_id: string; name: string; slug: string; body: string; status: string; source: string }> }
interface Crm { on: boolean; synced: number; failing: number; last: string | null }

// Guide upkeep, French openings and the CRM sync, for Admin. A model writes; nothing goes live until it is approved here.
export default async function Guides() {
  await requireAdmin('/admin/guides');
  const [g, fr, crm] = await Promise.all([ask<G>('admin_read', 'guides_admin'), ask<Fr>('admin_read', 'fr_intros_list'), ask<Crm>('admin_read', 'crm_status')]);
  return (
    <>
      <Head title="Guides and languages" purpose="Plainer guide sections drafted by the assistant, the guide screenshots after each release, the French model openings and the CRM sync." />
      <Card title="Guide rewrites"><p className="pm" style={{ marginBottom: '.5rem' }}>Ask for a rewrite of any section, or let the weekly upkeep pick the longest ones. Read the draft, then approve it to put it live. The next release copies approved text into the guide files.</p>
        <ActForm call="admin_do" name="guide_rewrite_queue" label="Ask for a rewrite" done="Queued. The draft shows below within the hour.">
          <label className="pl" htmlFor="gr-s">Section</label><select id="gr-s" name="section_id" className="pi">{g.sections.map((s) => <option key={s.id} value={s.id}>{s.portal}: {s.title}</option>)}</select>
          <label className="pl" htmlFor="gr-n">What to change (optional)</label><input id="gr-n" name="note" className="pi" maxLength={300} placeholder="Shorter, and start with the button to press" /></ActForm>
        <Table caption="Rewrites" rows={g.rewrites} empty="No rewrites yet." cols={[{ head: 'Section', cell: (r) => <>{r.portal}: {r.title}{r.note ? <><br /><span className="pm">{r.note}</span></> : null}</> },
          { head: 'Draft', cell: (r) => r.draft ? <details><summary className="pm">Read the start</summary><pre className="pm" style={{ whiteSpace: 'pre-wrap' }}>{r.draft}</pre></details> : r.status === 'written' ? 'No new text (the assistant is off or over its allowance)' : '' },
          { head: 'State', cell: (r) => <Badge tone={r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'muted'}>{r.status}</Badge> },
          { head: '', cell: (r) => r.status === 'written' ? <Decide id={r.id} /> : when(r.created_at) }]} /></Card>
      <Card title="Guide screenshots"><Kv rows={[['Current', String(g.shots.current)], ['Due after this release', String(g.shots.due)], ['Retrying', String(g.shots.failed)], ['Given up', String(g.shots.given_up)]]} />
        <p className="pm" style={{ margin: '.5rem 0' }}>After each release every page a guide shows is due for a new screenshot. The upkeep script takes them; a failure tries again after an hour, six hours and a day, then waits here with a To do.</p>
        <Table caption="Screenshot problems" rows={g.problems} empty="No problems." cols={[{ head: 'Page', cell: (p) => p.path }, { head: 'Section', cell: (p) => p.section }, { head: 'Tries', num: true, cell: (p) => p.attempts },
          { head: 'State', cell: (p) => <>{p.status}{p.status === 'failed' ? `, next ${when(p.next_try_at)}` : ''}{p.error ? <span className="pm"> {p.error}</span> : null}</> }]} />
        {g.shots.failed + g.shots.given_up ? <ActForm call="admin_do" name="guide_shots_retry" label="Clear the queue and try them all again" done="Queued again." /> : null}</Card>
      <Card title="French model openings"><p className="pm" style={{ marginBottom: '.5rem' }}>When a model has an approved English opening, the assistant translates it. Approve it (or correct it first) to show it on the French page.{fr.on ? '' : ' The French pages are switched off in Settings, search.'}</p>
        <Table caption="French openings" rows={fr.rows} empty="No French openings yet." cols={[{ head: 'Model', cell: (r) => <a href={`/fr/valeur/${r.slug}`}>{r.name}</a> }, { head: 'State', cell: (r) => <Badge tone={r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'muted'}>{r.status}</Badge> },
          { head: 'Text', cell: (r) => <ActForm call="admin_do" name="fr_intro_decide" hidden={{ model_id: r.model_id, approve: 'true' }} label={r.status === 'approved' ? 'Save' : 'Approve'} done="Saved.">
            <label className="sr-only" htmlFor={`fr-${r.model_id}`}>French opening</label><textarea id={`fr-${r.model_id}`} name="body" className="pi" rows={3} maxLength={700} defaultValue={r.body} /></ActForm> }]} /></Card>
      <Card title="Partner CRM"><Kv rows={[['Sync', crm.on ? 'On (each lead goes over once the CRM key is set on the server)' : 'Off in Settings, growth'], ['Leads synced', String(crm.synced)], ['Failing', String(crm.failing)], ['Last sync', crm.last ? when(crm.last) : 'not yet']]} /></Card>
    </>
  );
}
