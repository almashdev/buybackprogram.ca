import { stop } from '@/lib/dates';
import { redirect } from 'next/navigation';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Records, cad, when } from '@/features/portal/ui';
import { ShopPhotos } from '@/features/shop/ShopPhotos';
import { newsLines, type ShopNewsStats } from '@/features/shop/news-stats';
import { StepForm } from '@/features/uploads/parts';
import { shopPath } from '@/server/shop';
import { ask, requireStaff } from '@/server/staff';

interface Item { id: string; number: string; title: string; storage: string | null; condition: string; condition_label: string; colour: string | null; description: string | null;
  price_cents: number; status: 'draft' | 'listed' | 'reserved' | 'sold'; from_sale: boolean; updated_at: string; photos: Array<{ id: string }> }
interface Data { items: Item[]; ready: Array<{ id: string; model_name: string; storage: string | null; condition: string; sale_code: string }>; conditions: Array<{ id: string; label: string }>; photos_max: number; news: ShopNewsStats }
const TONE = { draft: 'muted', listed: 'ok', reserved: 'warm', sold: 'muted' } as const;
const NEXT: Record<Item['status'], Array<[Item['status'], string]>> = { draft: [['listed', 'List in the shop']], listed: [['reserved', 'Reserve'], ['sold', 'Mark sold'], ['draft', 'Take off the shop']], reserved: [['sold', 'Mark sold'], ['listed', 'Back to listed']], sold: [] };

// The resale shop (Sales, Intake and Admin): bought devices that are paid out, wiped and IMEI checked, or devices added
// by hand, with photos and a price. Listed devices show on /shop; a buyer's request arrives as a lead.
export default async function ShopStaff() {
  const me = await requireStaff('/staff/shop');
  if (!['admin', 'sales', 'intake'].includes(me.role)) redirect('/staff');
  const d = await ask<Data>('staff_read', 'resale_list');
  const condSelect = (id: string, value?: string) => <select id={id} name="condition" className="pi" defaultValue={value ?? 'good'}>{d.conditions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>;
  return (
    <>
      <Live topics={['shop']} />
      <Head title="Shop" purpose="A device is listed once it has a photo. A request to buy arrives in Leads." />
      <Card title="New devices by email">{newsLines(d.news).map((l) => <p key={l} className="pm">{l}</p>)}</Card>
      {d.ready.length ? <Card title="Bought devices ready to sell">
        <ActForm call="staff_do" name="resale_save" label="Add to the shop list" done="Added as a draft. Add photos, then list it.">
          <label className="pl" htmlFor="r-dev">Device</label>
          <select id="r-dev" name="device_id" className="pi">{d.ready.map((r) => <option key={r.id} value={r.id}>{r.model_name}{r.storage ? `, ${r.storage}` : ''} ({r.condition}), sale {r.sale_code}</option>)}</select>
          <label className="pl" htmlFor="r-price">Price in dollars</label><input id="r-price" name="$:price_cents" className="pi" inputMode="decimal" />
          <label className="pl" htmlFor="r-col">Colour (optional)</label><input id="r-col" name="colour" className="pi" maxLength={40} />
        </ActForm></Card> : null}
      <Card title="Add a device by hand">
        <ActForm call="staff_do" name="resale_save" label="Add to the shop list" done="Added as a draft. Add photos, then list it.">
          <label className="pl" htmlFor="h-title">Model</label><input id="h-title" name="title" className="pi" maxLength={100} placeholder="For example iPhone 13 Pro" />
          <label className="pl" htmlFor="h-sto">Storage (optional)</label><input id="h-sto" name="storage" className="pi" maxLength={10} placeholder="128GB" />
          <label className="pl" htmlFor="h-cond">Condition</label>{condSelect('h-cond')}
          <label className="pl" htmlFor="h-col">Colour (optional)</label><input id="h-col" name="colour" className="pi" maxLength={40} />
          <label className="pl" htmlFor="h-price">Price in dollars</label><input id="h-price" name="$:price_cents" className="pi" inputMode="decimal" />
          <label className="pl" htmlFor="h-desc">About this device (optional)</label><textarea id="h-desc" name="description" className="pi" rows={3} maxLength={2000} />
        </ActForm>
      </Card>
      {d.items.length ? <Records id="shop-devices">{d.items.map((i) => (
        <section key={i.id} className="pc"><h2>{i.number}: {i.title}{i.storage ? `, ${i.storage}` : ''}</h2>
          <p className="pm"><Badge tone={TONE[i.status]}>{i.status}</Badge> {cad(i.price_cents)}, {i.condition_label}{i.colour ? `, ${i.colour}` : ''}{i.from_sale ? ', bought from a seller' : ''}. Changed {stop(when(i.updated_at))}
            {i.status === 'listed' || i.status === 'reserved' ? <> <a className="underline" href={shopPath(i.number)} target="_blank" rel="noopener">Open in the shop</a></> : null}</p>
          {i.status !== 'sold' ? <>
            <ShopPhotos itemId={i.id} photos={i.photos.map((p) => p.id)} max={d.photos_max} />
            <details style={{ marginTop: '.75rem' }}><summary className="pm">Change the details</summary>
              <ActForm call="staff_do" name="resale_save" hidden={{ id: i.id }} label="Save" done="Saved.">
                <label className="pl" htmlFor={`t-${i.id}`}>Model</label><input id={`t-${i.id}`} name="title" className="pi" maxLength={100} defaultValue={i.title} />
                <label className="pl" htmlFor={`s-${i.id}`}>Storage</label><input id={`s-${i.id}`} name="storage" className="pi" maxLength={10} defaultValue={i.storage ?? ''} />
                <label className="pl" htmlFor={`c-${i.id}`}>Condition</label>{condSelect(`c-${i.id}`, i.condition)}
                <label className="pl" htmlFor={`o-${i.id}`}>Colour</label><input id={`o-${i.id}`} name="colour" className="pi" maxLength={40} defaultValue={i.colour ?? ''} />
                <label className="pl" htmlFor={`p-${i.id}`}>Price in dollars</label><input id={`p-${i.id}`} name="$:price_cents" className="pi" inputMode="decimal" defaultValue={i.price_cents / 100} />
                <label className="pl" htmlFor={`d-${i.id}`}>About this device</label><textarea id={`d-${i.id}`} name="description" className="pi" rows={3} maxLength={2000} defaultValue={i.description ?? ''} />
              </ActForm></details>
            <div className="pf pf--inline" style={{ marginTop: '.75rem' }}>{NEXT[i.status].map(([to, label]) => <StepForm key={to} waits={to === 'listed' ? [`shop:${i.id}`] : []} title={`Shop device ${i.number}`} href="/staff/shop" call="staff_do" name="resale_status" hidden={{ id: i.id, to }} label={label} inline done="Done."
              variant={to === 'listed' ? 'primary' : 'ghost'} confirm={to === 'sold' ? `Mark ${i.number} as sold? It leaves the shop for good.` : undefined} />)}</div>
          </> : null}
        </section>
      ))}</Records> : <p className="pm pe">No devices in the shop list yet.</p>}
    </>
  );
}
