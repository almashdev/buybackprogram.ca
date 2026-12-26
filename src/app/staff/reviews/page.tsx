import '@almash/kit/greetings/greetings.css';
import Link from 'next/link';
import { GreetingsAdmin } from '@almash/kit/greetings';
import { extra, greetingNote, type Greetings } from '@/features/greetings/words';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, cad, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

const FROM = { site: 'our review form', profile: 'the business profile', outside: 'added by an Admin' } as const;

interface Review { id: string; rating: number; body: string; display_name: string; status: 'pending' | 'published' | 'hidden'; hidden_reason: string | null; created_at: string; sale_id: string | null; sale_code: string | null; source?: 'site' | 'profile' | 'outside'; review_url?: string | null; match_note?: string | null; model: string | null }
interface Code { code: string; cents: number; bps: number | null; min_sale_cents: number; source: string; label: string | null; has_email: boolean; expires_at: string; uses: number; max_uses: number; created_at: string }

// Reviews from paid sellers (publish as written, or hide with a reason) and bonus codes (extra money on an offer).
export default async function Reviews() {
  const me = await requireSales();
  const [r, codes, greetings] = await Promise.all([ask<{ rows: Review[]; stats: { published: number; pending: number; hidden: number; average: number | null; asked: number } }>('staff_read', 'reviews_list'), ask<Code[]>('staff_read', 'bonus_codes_list'), ask<Greetings>('staff_read', 'greetings_read')]);
  return (
    <>
      <Head title="Reviews and bonus codes" purpose="Every review comes from a seller we paid. Publish it as written; hide only abuse, private details or a review of the wrong business, with a reason." />
      <Card title="Reviews"><Kv rows={[['Waiting for you', String(r.stats.pending)], ['Published', String(r.stats.published)], ['Hidden', String(r.stats.hidden)], ['Average published', r.stats.average !== null ? `${r.stats.average} of 5` : 'none yet'], ['Sellers asked', String(r.stats.asked)]]} />
        <Table caption="Reviews" rows={r.rows} empty="No reviews yet. Sellers are asked a few days after their payout." cols={[
          { head: 'Stars', cell: (x) => <Badge tone={x.rating >= 4 ? 'ok' : x.rating <= 2 ? 'bad' : 'warm'}>{x.rating} of 5</Badge> },
          { head: 'Review', cell: (x) => <>{x.body}<br /><span className="pm">{x.display_name}{x.model ? `, ${x.model}` : ''}, {x.sale_id ? <Link href={`/staff/sales/${x.sale_id}`}>{x.sale_code}</Link> : 'no sale matched'}, {when(x.created_at)}, from {FROM[x.source ?? 'site']}{x.review_url ? <> (<a href={x.review_url} rel="noopener nofollow" target="_blank">open</a>)</> : null}</span></> },
          { head: 'Status', cell: (x) => <>{x.status}{x.hidden_reason ? `: ${x.hidden_reason}` : ''}</> },
          { head: 'Decide', cell: (x) => <>{x.status !== 'published' ? <ActForm call="staff_do" name="review_decide" hidden={{ id: x.id, publish: 'true' }} label="Publish as written" inline done="Published." /> : null}
            {x.status !== 'hidden' ? <details><summary className="pm" style={{ cursor: 'pointer' }}>Hide</summary><ActForm call="staff_do" name="review_decide" hidden={{ id: x.id, publish: 'false' }} label="Hide it" variant="danger" done="Hidden.">
              <label className="pl" htmlFor={`h-${x.id}`}>Reason (kept in the audit log)</label><input id={`h-${x.id}`} name="reason" className="pi" maxLength={300} /></ActForm></details> : null}</> },
        ]} /></Card>
      {me.role === 'admin' ? <Card title="Add a review from elsewhere"><p className="pm" style={{ marginBottom: '.5rem' }}>Reviews on the business profile come in by themselves every morning. For a review left anywhere else, copy the stars, the name and the words exactly and paste the link, so anyone can check it. It is published as written and matched to a paid seller when the name and date fit.</p>
        <ActForm call="admin_do" name="outside_review_add" label="Add the review" done="Added and published.">
          <label className="pl" htmlFor="or-r">Stars</label><select id="or-r" name="rating" className="pi" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          <label className="pl" htmlFor="or-n">Reviewer&apos;s name as shown</label><input id="or-n" name="name" className="pi" maxLength={80} required />
          <label className="pl" htmlFor="or-b">Their words, exactly</label><textarea id="or-b" name="body" className="pi" rows={3} maxLength={4000} required />
          <label className="pl" htmlFor="or-d">Date written</label><input id="or-d" name="written_on" type="date" className="pi" />
          <label className="pl" htmlFor="or-u">Link to the review</label><input id="or-u" name="review_url" type="url" className="pi" placeholder="https://" required />
        </ActForm></Card> : null}
      <Card title="Bonus codes"><p className="pm" style={{ marginBottom: '.5rem' }}>A bonus code adds money to a seller&apos;s offer when it is made: the seller types it on the sell request, or it is matched by their email address. One use per sale unless you allow more. Prize codes from the game show here too.</p>
        <ActForm call="staff_do" name="bonus_code_make" label="Make a code" done="Made. It is at the top of the list.">
          <label className="pl" htmlFor="bc-c">Bonus in dollars (1 to 200)</label><input id="bc-c" name="$:cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
          <label className="pl" htmlFor="bc-m">Smallest sale it applies to, in dollars (optional)</label><input id="bc-m" name="$:min_sale_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
          <label className="pl" htmlFor="bc-e">For one person only: their email address (optional)</label><input id="bc-e" name="email" type="email" className="pi" />
          <label className="pl" htmlFor="bc-d">Days it stays good</label><input id="bc-d" name="days" className="pi" inputMode="numeric" defaultValue="30" style={{ width: '6rem' }} />
          <label className="pl" htmlFor="bc-u">How many sales may use it</label><input id="bc-u" name="max_uses" className="pi" inputMode="numeric" defaultValue="1" style={{ width: '6rem' }} />
          <label className="pl" htmlFor="bc-l">What it is for (shown on the offer)</label><input id="bc-l" name="label" className="pi" maxLength={80} placeholder="For example: Thank you for coming back" />
        </ActForm>
        <Table caption="Bonus codes" rows={codes} empty="No codes yet." cols={[
          { head: 'Code', cell: (c) => <b>{c.code}</b> }, { head: 'Bonus', num: true, cell: (c) => c.bps ? extra(c.bps, c.cents) : cad(c.cents) }, { head: 'From', cell: (c) => `${c.source}${c.has_email ? ', one person' : ''}` },
          { head: 'Min. sale', num: true, cell: (c) => c.min_sale_cents ? cad(c.min_sale_cents) : '' }, { head: 'Used', num: true, cell: (c) => c.bps ? `${c.uses}, once a person` : `${c.uses} of ${c.max_uses}` }, { head: 'Good until', cell: (c) => when(c.expires_at) },
        ]} /></Card>
      <details className="pc"><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Holiday greetings</summary>
        <p className="pm" style={{ margin: '.75rem 0' }}>{greetingNote(greetings)} We buy, so the percent here is added to what we pay for one offer.</p>
        <GreetingsAdmin data={greetings} points={false} /></details>
    </>
  );
}
