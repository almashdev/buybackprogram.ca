import { shortDay } from '@/lib/dates';
import { ActForm, ImportForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, cad } from '@/features/portal/ui';
import { priceKey } from '@/features/mobile/modules/staff-sales-shape';
import { ask, requireStaff, requireSales } from '@/server/staff';

interface Row { id: string; model: string; model_name: string; type: string; storage: string; condition: string; price_cents: number; set_on: string; active: boolean; stale: boolean; watchers: number }
interface Missing { slug: string; name: string; priced: number; left: Array<{ storage: string; conditions: string[] }> }
export default async function Prices({ searchParams }: { searchParams: Promise<{ type?: string; model?: string }> }) {
  await requireSales();
  const me = await requireStaff('/staff/prices');
  const sp = await searchParams, type = /^[a-z-]{2,40}$/.test(sp.type ?? '') ? sp.type! : 'iphone';
  const d = await ask<{ rows: Row[]; types: Array<{ id: string; name: string; no_price: number }>; max_age_days: number; missing: Missing[]; models: Array<{ slug: string; name: string }>; conditions: Array<{ id: string; label: string }> }>('staff_read', 'prices_list', { type });
  const label = (c: string) => d.conditions.find((x) => x.id === c)?.label ?? c;
  const priced = d.models.map((m) => ({ ...m, rows: d.rows.filter((r) => r.model === m.slug) })).filter((m) => m.rows.length);
  const stale = d.rows.filter((r) => r.stale && r.active).length;
  return (
    <>
      <Head title="Price table" purpose={`What we pay, by model, storage and condition. The estimator, quotes and the search pages read only this table. "Watching" counts the people who asked for an email when a price of that model goes up. A price not confirmed for ${d.max_age_days} days shows as "ask us".`}>
        <ActForm call="staff_do" name="prices_reviewed" hidden={{ type }} label="These prices are current" variant="primary" confirm="Confirm every active price of this device type as current today?" done="Confirmed." />
      </Head>
      <Tabs current={`/staff/prices?type=${type}`} items={d.types.map((t) => [`/staff/prices?type=${t.id}`, t.no_price ? `${t.name} (${t.no_price} with no price)` : t.name] as [string, string])} />
      {stale ? <Card title="Review needed" warn><p className="pm">{stale} prices are past the review window and show as "ask us" on the site. Check them, then confirm.</p></Card> : null}
      {d.missing.length ? <Card title="Models with no price">
        <p className="pm">These show "ask us" on the site. Open a model, type what we pay for each size and condition, and save. Boxes you leave empty stay "ask us".</p>
        {d.missing.map((m) => <details key={m.slug} className="pnp"><summary><b>{m.name}</b> <span className="pm">{m.priced ? `${m.left.reduce((n, l) => n + l.conditions.length, 0)} left to set` : 'no price yet'}</span></summary>
          <ActForm call="staff_do" name="prices_model_set" hidden={{ model: m.slug }} label={`Save ${m.name} prices`} done="Saved. They are on the site now.">
            {m.left.map((l) => <fieldset key={l.storage} className="pnp__row"><legend className="pl">{l.storage}, in dollars</legend>{l.conditions.map((c) => { const id = `n-${m.slug}-${l.storage}-${c}`; return <span key={c}><label className="pm" htmlFor={id}>{d.conditions.find((x) => x.id === c)?.label ?? c}</label><input id={id} name={`$:${priceKey(l.storage, c)}`} className="pi" inputMode="decimal" autoComplete="off" /></span>; })}</fieldset>)}
          </ActForm></details>)}
      </Card> : null}
      <Card title="Prices">
        {priced.length ? priced.map((m) => { const w = m.rows[0]!.watchers, old = m.rows.filter((r) => r.stale && r.active).length, off = m.rows.filter((r) => !r.active).length, top = Math.max(...m.rows.map((r) => r.price_cents)); return (
          <details key={m.slug} className="pnp" open={sp.model === m.slug}><summary><b>{m.name}</b> <span className="pm">up to {cad(top)}</span>{w ? <> <Badge tone="warm">{w} watching</Badge></> : null}{old ? <> <Badge tone="bad">{old} to review</Badge></> : null}{off ? <> <Badge>{off} paused</Badge></> : null}</summary>
            <Table caption={`${m.name} prices`} rows={m.rows} cols={[
              { head: 'Size and condition', cell: (r) => <>{r.storage}, {label(r.condition)}</> }, { head: 'Price', num: true, cell: (r) => cad(r.price_cents) }, { head: 'Set on', cell: (r) => <>{shortDay(r.set_on)}{r.stale ? <> <Badge tone="bad">review</Badge></> : null}{!r.active ? <> <Badge>paused</Badge></> : null}</> },
              { head: 'Change', cell: (r) => <ActForm call="staff_do" name="price_set" hidden={{ model: r.model, storage: r.storage, condition: r.condition }} label="Set" inline done="Set.">
                <label className="sr-only" htmlFor={`p-${r.id}`}>New price in dollars</label><input id={`p-${r.id}`} name="$:price_cents" className="pi" style={{ width: '6rem' }} inputMode="numeric" defaultValue={r.price_cents / 100} />
                <label className="pm"><input type="checkbox" role="switch" className="switch" name="b:active" defaultChecked={r.active} /> buying</label></ActForm> }]} /></details>); }) : <p className="pm pe">No prices for this device type yet.</p>}
      </Card>
      {me.role === 'admin' && priced.length ? <Card title="Change many prices at once">
        <ActForm call="admin_do" name="prices_shift" hidden={{ type }} label="Change the prices" confirm="Change every price you chose by this percent? They go live at once, and people who watch a price that goes up get an email." done="Changed. Check a few in the list above.">
          <label className="pl" htmlFor="ps-m">Which model</label><select id="ps-m" name="model" className="pi"><option value="">Every {d.types.find((x) => x.id === type)?.name ?? type} model</option>{priced.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select>
          <label className="pl" htmlFor="ps-p">Percent, for example -5 or 3</label><input id="ps-p" name="percent" className="pi" inputMode="text" maxLength={5} autoComplete="off" />
          <p className="pm">Each price moves by the percent, to the nearest $5. The most is 30 percent at a time.</p>
        </ActForm></Card> : null}
      <Card title="Import prices"><ImportForm /><p className="pm" style={{ marginTop: '.5rem' }}>Model is the model address (for example iphone-13). Condition is like-new, good, fair or broken. Price is in whole dollars. Every row is imported, or none.</p></Card>
      {me.role === 'admin' ? <Card title="Add a model">
        <ActForm call="admin_do" name="model_save" hidden={{ type }} label="Save model" done="Saved. Add its prices under Models with no price.">
          <label className="pl" htmlFor="m-name">Model name</label><input id="m-name" name="name" className="pi" maxLength={80} />
          <label className="pl" htmlFor="m-brand">Brand</label><input id="m-brand" name="brand" className="pi" maxLength={40} />
          <label className="pl" htmlFor="m-sizes">Storage sizes (for example 128GB, 256GB)</label><input id="m-sizes" name="storages" className="pi" maxLength={80} />
        </ActForm></Card> : null}
    </>
  );
}
