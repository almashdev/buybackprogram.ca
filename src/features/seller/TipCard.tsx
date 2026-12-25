import { rpc } from '@/server/db';
import { getSeller } from '@/server/seller';
import { dollars } from '@/server/site';
import { SellerForm, type Target } from './forms';
import { input, label } from './styles';

interface TipState { allowed: boolean; payout_cents: number | null; tipped_cents: number | null; max_cents: number; options: Array<{ pct: number; cents: number }> }

// Tips (ported from CarmaCars release 48, 3053): while the payout is being prepared, the seller may leave a tip for the
// team from it. Half goes to the salesperson, half to the person who received the device; the payout is lowered by it.
export async function TipCard({ target }: { target: Target }) {
  const seller = target.token ? null : await getSeller();
  const t = await rpc<TipState>('sale_tip_state', { p_token: target.token ?? null, p_seller: seller?.id ?? null, p_id: target.token ? null : target.id ?? null }).catch(() => null);
  if (!t) return null;
  if (t.tipped_cents) return <p className="text-sm text-grey-text mt-3" data-testid="tip-thanks">You left a {dollars(t.tipped_cents)} tip for the team. Thank you.</p>;
  if (!t.allowed || !t.payout_cents) return null;
  const opts = t.options.filter((o) => o.cents >= 100 && o.cents <= t.max_cents);
  return (
    <details className="mt-4" data-testid="tip-card">
      <summary className="cursor-pointer text-navy font-semibold">Leave a tip for the team (optional)</summary>
      <p className="text-sm text-grey-text my-2">It comes out of your {dollars(t.payout_cents)} payout and goes to the people who handled your sale. No tip is expected.</p>
      <SellerForm use="act" action="tip" target={target} button="Leave the tip" confirm="Take this tip from your payout?">
        <fieldset className="flex flex-wrap gap-4 mb-3"><legend className={label}>Choose a tip</legend>
          {opts.map((o) => <label key={o.pct} className="text-navy"><input type="radio" name="cents" value={o.cents} /> {o.pct}% ({dollars(o.cents)})</label>)}
        </fieldset>
        <label className={label} htmlFor="tip-own">Or an amount in dollars, up to {dollars(t.max_cents)}</label>
        <input id="tip-own" name="dollars" className={input} inputMode="decimal" style={{ maxWidth: '10rem' }} />
      </SellerForm>
    </details>
  );
}
