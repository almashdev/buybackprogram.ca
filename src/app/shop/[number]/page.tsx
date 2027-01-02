import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, product } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { LeadForm } from '@/features/forms/LeadForm';
import { SITE } from '@/lib/site-seo';
import { kindOf, pickedText } from '@/features/shop/pick';
import { ShopNewsBox } from '@/features/shop/ShopNewsBox';
import { shopItem, shopPath, shopPick } from '@/server/shop';
import { dollars } from '@/server/site';

export const dynamic = 'force-dynamic';
const fit = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s);

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const { number } = await params;
  const i = await shopItem(number);
  if (!i) return { title: 'Device not found', robots: { index: false, follow: true } };
  const name = [i.title, i.storage].filter(Boolean).join(' ');
  return pageMeta(SITE, { title: fit(`Used ${name}, ${i.condition_label}, ${dollars(i.price_cents)}`, 60), path: shopPath(i.number),
    description: fit(`Buy a used ${name} in ${i.condition_label.toLowerCase()} condition for ${dollars(i.price_cents)} CAD from BuyBack Program: inspected, wiped and IMEI checked.`, 160) }) as Metadata;
}

export default async function ShopDevice({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ pick?: string | string[] }> }) {
  const [{ number }, sp] = await Promise.all([params, searchParams]);
  const i = await shopItem(number);
  if (!i) notFound();
  const path = shopPath(i.number), pick = i.kind && kindOf(sp.pick) === i.kind && (await shopPick(i.kind).catch(() => null))?.number === i.number ? i.kind : undefined;
  const name = [i.title, i.storage].filter(Boolean).join(' ');
  const trail = [['Home', '/'], ['Shop', '/shop'], [name]] as const;
  const [first, ...rest] = i.photos;
  return (
    <Page offers={false} title={`Used ${name}`} lead={`${i.condition_label} condition. Inspected, wiped and IMEI checked.`} trail={trail}>
      {pick ? <p role="note" className="mb-8 rounded-lg border border-amber bg-amber/10 px-4 py-3 text-navy text-sm">{pickedText(i.kind_label!)} <Link className="underline" href="/shop">Pick another kind</Link></p> : null}
      <div className="grid md:grid-cols-2 gap-10">
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, sized by the box */}
          {first ? <img src={`/shop-photo/${first}`} alt={`${name}, photo 1`} className="w-full rounded-2xl object-cover aspect-square bg-secondary" /> : <p className="grid aspect-square place-items-center rounded-2xl bg-secondary text-sm text-grey-text">No photo yet</p>}
          {rest.length ? <ul className="grid grid-cols-4 gap-2">{rest.map((p, n) => <li key={p}>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, sized by the box */}
            <a href={`/shop-photo/${p}`} target="_blank" rel="noopener"><img src={`/shop-photo/${p}`} alt={`${name}, photo ${n + 2}`} loading="lazy" className="rounded-lg object-cover aspect-square bg-secondary hover:opacity-90 transition-opacity" /></a></li>)}</ul> : null}
        </div>
        <div>
          <p className="text-4xl font-bold text-navy">{dollars(i.price_cents)} <span className="text-lg font-normal text-grey-text">CAD</span></p>
          {i.status === 'reserved' ? <p className="mt-2 inline-block bg-navy text-white text-sm px-3 py-1 rounded-full">Reserved for another buyer. Ask to be next.</p> : null}
          <h2 className="font-semibold text-navy mt-8 mb-3">Details</h2>
          <dl className="space-y-2 text-sm">
            {([['Model', i.title], ['Storage', i.storage], ['Colour', i.colour], ['Condition', `${i.condition_label}: ${i.condition_summary}`], ['Shop number', i.number]] as const)
              .filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-3"><dt className="text-grey-text w-28 shrink-0">{k}</dt><dd className="text-navy">{v}</dd></div>)}
          </dl>
          {i.description ? <><h2 className="font-semibold text-navy mt-8 mb-2">About this device</h2><p className="text-grey-text whitespace-pre-line">{i.description}</p></> : null}
          <p className="text-grey-text text-sm mt-6">See how we grade condition on <Link className="underline text-navy" href="/devices#conditions">devices we buy</Link>, or <Link className="underline text-navy" href="/shop">back to the shop</Link>.</p>
        </div>
      </div>
      <section aria-labelledby="buy" className="mt-12 bg-secondary rounded-2xl border border-border p-6 sm:p-8">
        <h2 id="buy" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">Ask to buy this device</h2>
        <p className="text-grey-text mb-6">Send your details. A person on the team confirms the device is yours, how you pay and how you get it.</p>
        <LeadForm kind="buy" item={i.number} pick={pick} />
      </section>
      <ShopNewsBox kind={i.kind} />
      <JsonLd trail={trail} path={path} nodes={[product(SITE, { name: `Used ${name}`, path, description: `${i.condition_label} condition. ${i.condition_summary}`, images: i.photos.map((p) => `/shop-photo/${p}`), sku: i.number, priceCents: i.price_cents, currency: 'CAD', inStock: i.status === 'listed' })]} />
    </Page>
  );
}
