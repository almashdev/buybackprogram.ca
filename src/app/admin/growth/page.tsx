import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, cad, when } from '@/features/portal/ui';
import { env } from '@/lib/env';
import { ask, requireAdmin } from '@/server/staff';

interface Prize { id: string; label: string; short: string; cents: number; min_sale_cents: number; weight: number; active: boolean; odds_pct: number | null }
interface Partner { id: string; name: string; slug: string; contact_email: string | null; commission_cents: number; active: boolean; token: string; leads: number; sales_paid: number; owed_cents: number; paid_cents: number }
interface Campaign { id: string; subject: string; audience: string; status: string; created_at: string; sent_at: string | null; queued: number; sent: number }
interface Post { id: string; body: string; link: string | null; channels: string[]; publish_at: string; status: string; error: string | null; pillar: string | null }
interface Usage { today: Array<{ feature: string; calls: number; cents: number; refused: number; paused: boolean }>; days: Array<{ day: string; feature: string; cents: number }>; cap_cents: number; enabled: boolean }
const AUD: Record<string, string> = { all: 'Everyone who agreed to email', sellers: 'Sellers with an account', leads_no_sale: 'People who asked but did not sell' };

// Growth, for Admin: the prize game, referral partners, email campaigns and the assistant's daily allowance.
export default async function Growth() {
  await requireAdmin('/admin/growth');
  const [g, partners, c, ai, social] = await Promise.all([ask<{ prizes: Prize[]; stats: { plays_30d: number; claims_30d: number; codes_used: number; bonus_paid_cents: number } }>('admin_read', 'games_admin'),
    ask<Partner[]>('admin_read', 'partners_list'), ask<{ rows: Campaign[]; reach: Record<string, number>; per_day: number }>('admin_read', 'campaigns_list'), ask<Usage>('admin_read', 'ai_usage'), ask<{ rows: Post[]; per_day: number; on: boolean }>('admin_read', 'social_list')]);
  return (
    <>
      <Head title="Growth" purpose="The prize game, referral partners, campaigns and the assistant. Every amount here is paid on top of a sale, never instead of one." />
      <Card title="Prize game"><Kv rows={[['Games shown and played, 30 days', String(g.stats.plays_30d)], ['Codes claimed, 30 days', String(g.stats.claims_30d)], ['Codes used on a sale', String(g.stats.codes_used)], ['Bonus paid out', cad(g.stats.bonus_paid_cents)]]} />
        <p className="pm" style={{ margin: '.5rem 0' }}>The database draws each prize by its weight. Turn the game on or off, and set when it shows, in Settings, games. A weight of 0 takes a prize off the wheel.</p>
        <Table caption="Prizes" rows={g.prizes} cols={[{ head: 'Prize', cell: (p) => p.label }, { head: 'Chance', num: true, cell: (p) => p.odds_pct !== null ? `${p.odds_pct}%` : 'off' },
          { head: 'Change', cell: (p) => <ActForm call="admin_do" name="game_prize_save" hidden={{ id: p.id }} label="Save" inline done="Saved.">
            <label className="sr-only" htmlFor={`gp-c-${p.id}`}>Bonus in dollars</label><input id={`gp-c-${p.id}`} name="$:cents" className="pi" defaultValue={String(p.cents / 100)} style={{ width: '5rem' }} />
            <label className="sr-only" htmlFor={`gp-m-${p.id}`}>Smallest sale in dollars</label><input id={`gp-m-${p.id}`} name="$:min_sale_cents" className="pi" defaultValue={String(p.min_sale_cents / 100)} style={{ width: '6rem' }} />
            <label className="sr-only" htmlFor={`gp-w-${p.id}`}>Weight</label><input id={`gp-w-${p.id}`} name="weight" className="pi" defaultValue={String(p.weight)} style={{ width: '5rem' }} /></ActForm> }]} />
        <p className="pm">Columns of the form: bonus in dollars, smallest sale in dollars, weight.</p></Card>

      <Card title="Social posts"><p className="pm" style={{ marginBottom: '.5rem' }}>Write a post, choose the time and it goes to the Facebook page and, with a picture, to Instagram. Up to {social.per_day} a day; switch posting off in Settings, growth. Plain words, no long dashes, our own prices only.</p>
        <ActForm call="admin_do" name="social_save" label="Schedule the post" done="Scheduled.">
          <label className="pl" htmlFor="sp-b">Post</label><textarea id="sp-b" name="body" className="pi" rows={3} maxLength={2000} required placeholder="Prices for the iPhone 14 went up this week. See yours in a minute." />
          <label className="pl" htmlFor="sp-l">Link on our site (optional)</label><input id="sp-l" name="link" className="pi" placeholder="https://buybackprogram.ca/worth/iphone-14" />
          <label className="pl" htmlFor="sp-i">Picture link (needed for Instagram)</label><input id="sp-i" name="image_url" className="pi" placeholder="https://" />
          <label className="pl" htmlFor="sp-c">Where</label><select id="sp-c" name="j:channels" className="pi" defaultValue='["facebook"]'><option value='["facebook"]'>Facebook</option><option value='["facebook","instagram"]'>Facebook and Instagram</option><option value='["instagram"]'>Instagram</option></select>
          <label className="pl" htmlFor="sp-t">When (Toronto time)</label><input id="sp-t" name="publish_at" type="datetime-local" className="pi" required />
        </ActForm>
        <Table caption="Social posts" rows={social.rows} empty="No posts yet." cols={[{ head: 'Post', cell: (p) => p.body.slice(0, 140) }, { head: 'Where', cell: (p) => p.channels.join(', ') }, { head: 'When', cell: (p) => when(p.publish_at) },
          { head: 'State', cell: (p) => <Badge tone={p.status === 'posted' ? 'ok' : p.status === 'failed' ? 'bad' : 'muted'}>{p.status}</Badge> },
          { head: '', cell: (p) => p.status === 'scheduled' ? <ActForm call="admin_do" name="social_cancel" hidden={{ id: p.id }} label="Cancel" inline done="Cancelled." /> : p.error ?? null }]} />
        {social.rows.some((p) => p.status === 'draft') ? <>
          <h3 className="pl" style={{ marginTop: '1rem' }}>The plan to approve</h3>
          <p className="pm">Next month&apos;s posts are written on the plan day from our models and pages. Edit any of them, then approve: only an approved post is sent, at its time.</p>
          {social.rows.filter((p) => p.status === 'draft').map((p) => (
            <div key={p.id} style={{ borderTop: '1px solid var(--p-line)', padding: '.75rem 0' }}>
              <p className="pm"><strong>{when(p.publish_at)}</strong> · {p.pillar ?? 'Post'}{p.link ? ` · ${p.link}` : ''}</p>
              <ActForm call="admin_do" name="social_plan_decide" hidden={{ id: p.id, do: 'save' }} label="Save the edit" done="Saved.">
                <label className="pl" htmlFor={`spd-${p.id}`}>Post</label><textarea id={`spd-${p.id}`} name="body" className="pi" rows={3} maxLength={2000} defaultValue={p.body} />
              </ActForm>
              <ActForm call="admin_do" name="social_plan_decide" hidden={{ id: p.id, do: 'approve' }} label="Approve" variant="primary" inline done="Approved: it goes out at its time." />
              <ActForm call="admin_do" name="social_plan_decide" hidden={{ id: p.id, do: 'reject' }} label="Do not use" inline done="Set aside." />
            </div>))}
        </> : null}</Card>

      <Card title="Referral partners"><p className="pm" style={{ marginBottom: '.5rem' }}>Off until you add one. A partner shares their link; a request that arrives through it within 30 days is tied to them, and each paid sale earns their commission per device. They see their own page by private link, with no seller details.</p>
        <ActForm call="admin_do" name="partner_save" label="Add or update a partner" done="Saved.">
          <label className="pl" htmlFor="pt-n">Name</label><input id="pt-n" name="name" className="pi" maxLength={80} />
          <label className="pl" htmlFor="pt-s">Link name (letters, digits, dashes)</label><input id="pt-s" name="slug" className="pi" maxLength={40} placeholder="for-example-repair-shop" />
          <label className="pl" htmlFor="pt-e">Contact email</label><input id="pt-e" name="contact_email" type="email" className="pi" />
          <label className="pl" htmlFor="pt-c">Commission per paid device, in dollars</label><input id="pt-c" name="$:commission_cents" className="pi" style={{ width: '6rem' }} />
        </ActForm>
        <Table caption="Partners" rows={partners} empty="No partners yet." cols={[{ head: 'Partner', cell: (p) => <>{p.name}<br /><span className="pm">{env.appUrl}/?ref={p.slug}</span></> },
          { head: 'Leads', num: true, cell: (p) => p.leads }, { head: 'Paid sales', num: true, cell: (p) => p.sales_paid }, { head: 'Owed', num: true, cell: (p) => cad(p.owed_cents) }, { head: 'Paid', num: true, cell: (p) => cad(p.paid_cents) },
          { head: 'Their page', cell: (p) => <a href={`/partner/${p.token}`} target="_blank" rel="noopener">Open</a> },
          { head: 'Pay', cell: (p) => p.owed_cents ? <ActForm call="admin_do" name="partner_pay" hidden={{ id: p.id }} label="Mark paid" inline done="Recorded."><label className="sr-only" htmlFor={`pp-${p.id}`}>Reference</label><input id={`pp-${p.id}`} name="reference" className="pi" placeholder="Payment reference" maxLength={80} /></ActForm> : null }]} /></Card>

      <Card title="Email campaigns"><p className="pm" style={{ marginBottom: '.5rem' }}>Sent only to people who may get marketing email from BuyBack Program, each with a one-click unsubscribe. At most {c.per_day} a day: a larger list goes out over the following days by itself.</p>
        <Kv rows={Object.entries(c.reach).map(([k, n]) => [AUD[k] ?? k, String(n)])} />
        <ActForm call="admin_do" name="campaign_save" label="Save as a draft" done="Saved. Send it from the list.">
          <label className="pl" htmlFor="cm-s">Subject (5 to 70 characters)</label><input id="cm-s" name="subject" className="pi" maxLength={70} />
          <label className="pl" htmlFor="cm-h">Heading</label><input id="cm-h" name="heading" className="pi" maxLength={90} />
          <label className="pl" htmlFor="cm-b">Text</label><textarea id="cm-b" name="body" rows={5} className="pi" maxLength={4000} />
          <label className="pl" htmlFor="cm-bl">Button words (optional)</label><input id="cm-bl" name="button_label" className="pi" maxLength={40} placeholder="Get my quote" />
          <label className="pl" htmlFor="cm-bp">Button page on this site</label><input id="cm-bp" name="button_path" className="pi" defaultValue="/#estimator" maxLength={120} />
          <label className="pl" htmlFor="cm-a">Who gets it</label><select id="cm-a" name="audience" className="pi">{Object.entries(AUD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </ActForm>
        <Table caption="Campaigns" rows={c.rows} empty="No campaigns yet." cols={[{ head: 'Subject', cell: (x) => x.subject }, { head: 'To', cell: (x) => AUD[x.audience] ?? x.audience },
          { head: 'Status', cell: (x) => x.status === 'draft' ? <ActForm call="admin_do" name="campaign_send" hidden={{ id: x.id }} label="Send" inline confirm="Send this campaign now? It goes out over the next days at the daily pace." done="Queued." /> : <>{x.sent} of {x.queued} sent, {when(x.sent_at)}</> }]} /></Card>

      <Card title="Assistant (chat answers)"><Kv rows={[['Status', ai.enabled ? <Badge tone="ok">on</Badge> : <Badge>off</Badge>], ['Daily allowance per feature', cad(ai.cap_cents)]]} />
        <Table caption="AI use today" rows={ai.today} empty="No use today." cols={[{ head: 'Feature', cell: (u) => u.feature }, { head: 'Calls', num: true, cell: (u) => u.calls }, { head: 'Cost', num: true, cell: (u) => `$${(u.cents / 100).toFixed(2)}` },
          { head: 'Refused', num: true, cell: (u) => u.refused }, { head: 'State', cell: (u) => u.paused ? <Badge tone="warm">paused</Badge> : <Badge tone="ok">running</Badge> }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>Prices in chat always come from the price table. The assistant only words answers from the FAQ; anything else goes to Sales.</p></Card>
    </>
  );
}
