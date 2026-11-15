import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, cad, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

interface Review { id: string; rating: number; body: string; display_name: string; status: 'pending' | 'published' | 'hidden'; hidden_reason: string | null; created_at: string; sale_id: string; sale_code: string; model: string | null }
interface Code { code: string; cents: number; min_sale_cents: number; source: string; label: string | null; has_email: boolean; expires_at: string; uses: number; max_uses: number; created_at: string }

// Reviews from paid sellers (publish as written, or hide with a reason) and bonus codes (extra money on an offer).
export default async function Reviews() {
  await requireSales();
  const [r, codes] = await Promise.all([ask<{ rows: Review[]; stats: { published: number; pending: number; hidden: number; average: number | null; asked: number } }>('staff_read', 'reviews_list'), ask<Code[]>('staff_read', 'bonus_codes_list')]);
  return (
    <>
      <Head title="Reviews and bonus codes" purpose="Every review comes from a seller we paid. Publish it as written; hide only abuse, private details or a review of the wrong business, with a reason." />
      <Card title="Reviews"><Kv rows={[['Waiting for you', String(r.stats.pending)], ['Published', String(r.stats.published)], ['Hidden', String(r.stats.hidden)], ['Average published', r.stats.average !== null ? `${r.stats.average} of 5` : 'none yet'], ['Sellers asked', String(r.stats.asked)]]} />
        <Table caption="Reviews" rows={r.rows} empty="No reviews yet. Sellers are asked a few days after their payout." cols={[
          { head: 'Stars', cell: (x) => <Badge tone={x.rating >= 4 ? 'ok' : x.rating <= 2 ? 'bad' : 'warm'}>{x.rating} of 5</Badge> },
          { head: 'Review', cell: (x) => <>{x.body}<br /><span className="pm">{x.display_name}{x.model ? `, ${x.model}` : ''}, <Link href={`/staff/sales/${x.sale_id}`}>{x.sale_code}</Link>, {when(x.created_at)}</span></> },
          { head: 'Status', cell: (x) => <>{x.status}{x.hidden_reason ? `: ${x.hidden_reason}` : ''}</> },
          { head: 'Decide', cell: (x) => <>{x.status !== 'published' ? <ActForm call="staff_do" name="review_decide" hidden={{ id: x.id, publish: 'true' }} label="Publish as written" inline done="Published." /> : null}
            {x.status !== 'hidden' ? <details><summary className="pm" style={{ cursor: 'pointer' }}>Hide</summary><ActForm call="staff_do" name="review_decide" hidden={{ id: x.id, publish: 'false' }} label="Hide it" variant="danger" done="Hidden.">
              <label className="pl" htmlFor={`h-${x.id}`}>Reason (kept in the audit log)</label><input id={`h-${x.id}`} name="reason" className="pi" maxLength={300} /></ActForm></details> : null}</> },
        ]} /></Card>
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
          { head: 'Code', cell: (c) => <b>{c.code}</b> }, { head: 'Bonus', num: true, cell: (c) => cad(c.cents) }, { head: 'From', cell: (c) => `${c.source}${c.has_email ? ', one person' : ''}` },
          { head: 'Min. sale', num: true, cell: (c) => c.min_sale_cents ? cad(c.min_sale_cents) : '' }, { head: 'Used', num: true, cell: (c) => `${c.uses} of ${c.max_uses}` }, { head: 'Good until', cell: (c) => when(c.expires_at) },
        ]} /></Card>
    </>
  );
}
