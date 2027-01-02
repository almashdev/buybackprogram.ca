import Link from 'next/link';
import '@almash/kit/social/social.css';
import { SocialPlanView, SOCIAL_INTRO, type SocialFormProps, type SocialPlan } from '@almash/kit/social';
import '@almash/kit/greetings/greetings.css';
import { GreetingsAdmin } from '@almash/kit/greetings';
import { GREETING_SAID, greetingNote, type Greetings } from '@/features/greetings/words';
import { saveGreeting } from '@/server/actions/greetings';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, Tabs, cad, when } from '@/features/portal/ui';
import { endsLine, termsLine, type PartnerTerms } from '@/features/partner/words';
import { cadExact } from '@/lib/cad';
import { env } from '@/lib/env';
import { ask, requireAdmin } from '@/server/staff';

interface Prize { id: string; label: string; short: string; cents: number; min_sale_cents: number; weight: number; active: boolean; odds_pct: number | null }
interface Partner extends PartnerTerms { id: string; name: string; slug: string; contact_email: string | null; commission_cents: number; held_cents: number; held_why: string | null; next_cents: number | null; next_from: string | null; token: string; leads: number; sales_paid: number; owed_cents: number; to_pay_cents: number; paid_cents: number }
interface Campaign { id: string; subject: string; audience: string; status: string; created_at: string; sent_at: string | null; queued: number; sent: number }
interface Post { id: string; body: string; link: string | null; channels: string[]; publish_at: string; status: string; error: string | null; pillar: string | null }
interface Usage { today: Array<{ feature: string; calls: number; cents: number; refused: number; paused: boolean }>; days: Array<{ day: string; feature: string; cents: number }>; cap_cents: number; enabled: boolean }
const AUD: Record<string, string> = { all: 'Everyone who agreed to email', sellers: 'Sellers with an account', leads_no_sale: 'People who asked but did not sell' };

const DONE: Record<string, string> = { save: 'Saved as a draft: approve it again.', regenerate: 'Written again. Read it, then approve it.', approve: 'Approved: it goes out at its time.', approve_all: 'Every draft is approved.', reject: 'Set aside.', posted: 'Marked as posted.' };
// The social plan's buttons (kit social, almash REQ-008, REQ-078): each one is a door call admin_do social_decide.
function SocialForm({ label, hidden, quiet, children }: SocialFormProps) {
  return <ActForm call="admin_do" name="social_decide" hidden={hidden} label={label} variant={quiet ? 'ghost' : 'primary'} done={DONE[hidden.do]}>{children}</ActForm>;
}

const TABS: Array<[string, string]> = [['/admin/growth', 'Growth'], ['/admin/growth?view=greetings', 'Holiday greetings']];
async function HolidayGreetings({ said }: { said?: string }) {
  const g = await ask<Greetings>('staff_read', 'greetings_read');
  const answer = said ? GREETING_SAID[said] : undefined;
  return (
    <>
      <Head title="Growth" purpose="A greeting by email on each holiday, with a bonus code for the next sale." />
      <Tabs items={TABS} current="/admin/growth?view=greetings" />
      <section className="pc">
        {answer ? <p role="status" className={said === 'saved' ? 'pf__ok' : 'pf__err'}>{answer}</p> : null}
        <p className="pm" style={{ marginBottom: '.75rem' }}>{greetingNote(g)} We buy, so the percent here is added to what we pay for one offer.</p>
        <GreetingsAdmin data={g} save={saveGreeting} points={false} />
      </section>
    </>
  );
}

// Growth, for Admin: the prize game, referral partners, email campaigns, social posts and the plan, and the assistant's daily allowance.
export default async function Growth({ searchParams }: { searchParams: Promise<{ month?: string; view?: string; said?: string }> }) {
  await requireAdmin('/admin/growth');
  const sp = await searchParams;
  if (sp.view === 'greetings') return <HolidayGreetings said={sp.said} />;
  const [g, partners, c, ai, social, plan] = await Promise.all([ask<{ prizes: Prize[]; stats: { plays_30d: number; claims_30d: number; codes_used: number; bonus_paid_cents: number } }>('admin_read', 'games_admin'),
    ask<Partner[]>('admin_read', 'partners_list'), ask<{ rows: Campaign[]; reach: Record<string, number>; per_day: number }>('admin_read', 'campaigns_list'), ask<Usage>('admin_read', 'ai_usage'), ask<{ rows: Post[]; per_day: number; on: boolean }>('admin_read', 'social_list'),
    ask<SocialPlan>('admin_read', 'social_plan', /^\d{4}-\d{2}-\d{2}$/.test(sp.month ?? '') ? { month: sp.month } : {})]);
  return (
    <>
      <Head title="Growth" purpose="Prize game, partners, campaigns and the assistant. Every amount is paid on top of a sale." />
      <Tabs items={TABS} current="/admin/growth" />
      <Card title="Prize game"><Kv rows={[['Games shown and played, 30 days', String(g.stats.plays_30d)], ['Codes claimed, 30 days', String(g.stats.claims_30d)], ['Codes used on a sale', String(g.stats.codes_used)], ['Bonus paid out', cad(g.stats.bonus_paid_cents)]]} />
        <p className="pm" style={{ margin: '.5rem 0' }}>The database draws each prize by its weight. Turn the game on or off, and set when it shows, in Settings, games. A weight of 0 takes a prize off the wheel.</p>
        <Table caption="Prizes" rows={g.prizes} cols={[{ head: 'Prize', cell: (p) => p.label }, { head: 'Chance', num: true, cell: (p) => p.odds_pct !== null ? `${p.odds_pct}%` : 'off' },
          { head: 'Change', cell: (p) => <ActForm call="admin_do" name="game_prize_save" hidden={{ id: p.id }} label="Save" inline done="Saved.">
            <label className="pfl" htmlFor={`gp-c-${p.id}`}>Bonus in dollars<input id={`gp-c-${p.id}`} name="$:cents" className="pi" inputMode="decimal" defaultValue={String(p.cents / 100)} style={{ width: '5rem' }} /></label>
            <label className="pfl" htmlFor={`gp-m-${p.id}`}>Smallest sale in dollars<input id={`gp-m-${p.id}`} name="$:min_sale_cents" className="pi" inputMode="decimal" defaultValue={String(p.min_sale_cents / 100)} style={{ width: '6rem' }} /></label>
            <label className="pfl" htmlFor={`gp-w-${p.id}`}>Weight<input id={`gp-w-${p.id}`} name="weight" className="pi" defaultValue={String(p.weight)} style={{ width: '5rem' }} /></label></ActForm> }]} /></Card>

      <Card title="Social posts"><p className="pm" style={{ marginBottom: '.5rem' }}>Write a post, choose the time and it goes to the Facebook page and, with a picture, to Instagram. Up to {social.per_day} a day; switch posting off in Settings, growth. Plain words, no long dashes, our own prices only.</p>
        <ActForm call="admin_do" name="social_save" label="Schedule the post" done="Scheduled.">
          <label className="pl" htmlFor="sp-b">Post</label><textarea id="sp-b" name="body" className="pi" rows={3} maxLength={2000} required placeholder="Prices for the iPhone 14 went up this week. See yours in a minute." />
          <label className="pl" htmlFor="sp-l">Link on our site (optional)</label><input id="sp-l" name="link" className="pi" placeholder="https://" />
          <label className="pl" htmlFor="sp-i">Picture link (needed for Instagram)</label><input id="sp-i" name="image_url" className="pi" placeholder="https://" />
          <label className="pl" htmlFor="sp-c">Where</label><select id="sp-c" name="j:channels" className="pi" defaultValue='["facebook"]'><option value='["facebook"]'>Facebook</option><option value='["facebook","instagram"]'>Facebook and Instagram</option><option value='["instagram"]'>Instagram</option></select>
          <label className="pl" htmlFor="sp-t">When (Toronto time)</label><input id="sp-t" name="publish_at" type="datetime-local" className="pi" required />
        </ActForm>
        <Table caption="Social posts" rows={social.rows.filter((p) => p.status !== 'draft')} empty="No posts yet." cols={[{ head: 'Post', cell: (p) => p.body.slice(0, 140) }, { head: 'Where', cell: (p) => p.channels.join(', ') }, { head: 'When', cell: (p) => when(p.publish_at) },
          { head: 'State', cell: (p) => <Badge tone={p.status === 'posted' ? 'ok' : p.status === 'failed' ? 'bad' : 'muted'}>{p.status}</Badge> },
          { head: '', cell: (p) => p.status === 'scheduled' ? <ActForm call="admin_do" name="social_cancel" hidden={{ id: p.id }} label="Cancel" inline done="Cancelled." /> : p.error ?? null }]} />
      </Card>

      <Card title="Social plan"><p className="pm" style={{ marginBottom: '.5rem' }}>{SOCIAL_INTRO} An approved post goes to the Facebook page at its time by itself.</p>
        <SocialPlanView plan={plan} origin={env.appUrl} monthHref={(m) => `/admin/growth?month=${m}`} Form={SocialForm} /></Card>

      <Card title="Referral partners"><p className="pm" style={{ marginBottom: '.5rem' }}>A request within 30 days of a partner&apos;s link is theirs. They sign the terms on their page once you approve them in <Link className="underline" href="/admin/settings#partner-terms">Settings</Link>. A partner is paid by an approved <Link className="underline" href="/staff/partner-statements">monthly statement</Link>, with the <Link className="underline" href="/staff/payout-run">payout run</Link>.</p>
        <ActForm call="admin_do" name="partner_save" label="Add or update a partner" done="Saved.">
          <label className="pl" htmlFor="pt-n">Name</label><input id="pt-n" name="name" className="pi" maxLength={80} />
          <label className="pl" htmlFor="pt-s">Link name (letters, digits, dashes)</label><input id="pt-s" name="slug" className="pi" maxLength={40} placeholder="for-example-repair-shop" />
          <label className="pl" htmlFor="pt-e">Contact email</label><input id="pt-e" name="contact_email" type="email" className="pi" />
          <label className="pl" htmlFor="pt-c">Commission per paid device, in dollars</label><input id="pt-c" name="$:commission_cents" className="pi" inputMode="decimal" style={{ width: '6rem' }} />
        </ActForm>
        <Table caption="Partners" rows={partners} empty="No partners yet." cols={[{ head: 'Partner', cell: (p) => <>{p.name}{endsLine(p) ? <> <Badge>{endsLine(p)}</Badge></> : null}<br /><span className="pm">{env.appUrl}/?ref={p.slug}</span><br /><a href={`/partner/${p.token}`} target="_blank" rel="noopener">Their page</a></> },
          { head: 'For each device', num: true, cell: (p) => <>{cad(p.commission_cents)}{p.next_cents !== null ? <><br /><span className="pm">{cad(p.next_cents)} from {p.next_from}</span></> : null}</> }, { head: 'Leads', num: true, cell: (p) => p.leads }, { head: 'Paid sales', num: true, cell: (p) => p.sales_paid }, { head: 'Owed', num: true, cell: (p) => cad(p.owed_cents) }, { head: 'Paid', num: true, cell: (p) => cad(p.paid_cents) },
          { head: 'Terms', cell: (p) => { const t = termsLine(p); return <>{t ? <Badge tone={t.tone}>{t.text}</Badge> : null}{p.terms?.copies[0] ? <> <a href={`/partner/${p.token}/terms`} target="_blank" rel="noopener">Signed copy</a></> : null}</>; } },
          { head: 'Do', cell: (p) => <>{p.held_why ? <p className="pf__err">{cadExact(p.held_cents)} waits. {p.held_why}</p> : null}{p.to_pay_cents ? <ActForm call="admin_do" name="partner_pay" hidden={{ id: p.id }} label={`Mark ${cadExact(p.to_pay_cents)} paid`} inline done="Recorded."><label className="sr-only" htmlFor={`pp-${p.id}`}>Reference</label><input id={`pp-${p.id}`} name="reference" className="pi" placeholder="Payment reference" maxLength={80} style={{ width: '10rem' }} /></ActForm> : null}
            {p.active && !p.ends_on ? <ActForm call="admin_do" name="partner_end" hidden={{ id: p.id }} label="End it" inline confirm={`End the partnership with ${p.name}? They get an email with the last day, after the notice set in Settings, partners.`} done="They get an email with the last day." />
            : <ActForm call="admin_do" name="partner_keep" hidden={{ id: p.id }} label={p.active ? 'Keep it' : 'Start again'} inline done="The partnership goes on. They get an email." />}</> }]} /></Card>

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
        <Table caption="AI use today" list={{ tools: false }} rows={ai.today} empty="No use today." cols={[{ head: 'Feature', cell: (u) => u.feature }, { head: 'Calls', num: true, cell: (u) => u.calls }, { head: 'Cost', num: true, cell: (u) => `$${(u.cents / 100).toFixed(2)}` },
          { head: 'Refused', num: true, cell: (u) => u.refused }, { head: 'State', cell: (u) => u.paused ? <Badge tone="warm">paused</Badge> : <Badge tone="ok">running</Badge> }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>Prices in chat always come from the price table. The assistant only words answers from the FAQ; anything else goes to Sales.</p></Card>
    </>
  );
}
