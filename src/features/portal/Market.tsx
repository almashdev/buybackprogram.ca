import { ActForm } from './Act';
import { Badge, Card, Table, cad, when } from './ui';
import { SAMPLE_CONDITIONS, sourceMix, type MarketRow } from '@/lib/market-words';
import { ask } from '@/server/staff';

// REQ-106: the market price screen for Admin and Sales. One row per iPhone model, storage and condition: the market median, the
// samples behind it by source, when it was last worked out, the offer and listing price it gives, the price in the table and
// whether it is pinned (a pinned price is never changed by the daily job). Also the form for a manual Marketplace sample.
export async function MarketPrices() {
  const [rows, prices] = await Promise.all([ask<MarketRow[]>('staff_read', 'price_market'), ask<{ rows: Array<{ model: string; model_name: string }> }>('staff_read', 'prices_list', { type: 'iphone' })]);
  const models = [...new Map(prices.rows.map((r) => [r.model, r.model_name])).entries()];
  return (<>
    <Card title="Market prices">
      <p className="pm">Offer is the market median times the offer factor, listing is the median times the listing factor (both are Admin settings). A row with too few samples is marked and the daily job leaves its table price alone. Pin a table price to stop the job changing it.</p>
      <Table caption="Market prices" rows={rows} empty="No market prices yet. The daily job fills this in, or add a sample below." cols={[
        { head: 'Model', cell: (r) => `${r.model}, ${r.storage}, ${r.condition}` },
        { head: 'Market median', num: true, cell: (r) => cad(r.median_cents) },
        { head: 'Samples', cell: (r) => <>{r.samples} ({sourceMix(r.sources)}){!r.enough ? <> <Badge tone="warm">few</Badge></> : null}</> },
        { head: 'Updated', cell: (r) => when(r.updated_at) },
        { head: 'Offer', num: true, cell: (r) => cad(r.offer_cents) },
        { head: 'Listing', num: true, cell: (r) => cad(r.listing_cents) },
        { head: 'In the table', num: true, cell: (r) => <>{r.price_cents === null ? 'not set' : cad(r.price_cents)}{r.pinned ? <> <Badge tone="ok">pinned</Badge></> : null}</> },
        { head: 'Pin', cell: (r) => r.price_cents === null ? null : <ActForm call="staff_do" name="price_market_pin" inline hidden={{ model: r.slug, storage: r.storage, condition: r.condition, 'b:pinned': String(!r.pinned) }} label={r.pinned ? 'Unpin' : 'Pin'} confirm={r.pinned ? 'Unpin this price? The daily job may change it again.' : undefined} done={r.pinned ? 'Unpinned.' : 'Pinned.'} /> }]} />
    </Card>
    <Card title="Add a Marketplace sample">
      <p className="pm">A price you saw on Marketplace or anywhere else. It counts with the other samples at the next daily run.</p>
      <ActForm call="staff_do" name="price_market_sample" label="Add the sample" done="Added. It counts at the next daily run.">
        <label className="pl" htmlFor="ms-model">Model</label><select id="ms-model" name="model" className="pi">{models.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}</select>
        <label className="pl" htmlFor="ms-storage">Storage (for example 128GB)</label><input id="ms-storage" name="storage" className="pi" maxLength={8} placeholder="128GB" />
        <label className="pl" htmlFor="ms-cond">Condition</label><select id="ms-cond" name="condition" className="pi" defaultValue="good">{SAMPLE_CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        <label className="pl" htmlFor="ms-price">Price in dollars</label><input id="ms-price" name="$:price_cents" className="pi" inputMode="decimal" placeholder="640" />
        <input type="hidden" name="source" value="manual_marketplace" />
      </ActForm>
    </Card>
  </>);
}
