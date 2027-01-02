import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { KindTiles } from '@almash/kit/by-category/KindTiles';
import { PICK_LEAD, PICK_TITLE, PICK_WORDS } from '@/features/shop/pick';
import { ShopNewsBox } from '@/features/shop/ShopNewsBox';
import { ShopCard } from '@/features/shop/ShopCard';
import { SITE } from '@/lib/site-seo';
import { shopKinds, shopList } from '@/server/shop';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Shop Used Phones, Tablets and Laptops', path: '/shop',
  description: 'Used phones, tablets and laptops from BuyBack Program: inspected, wiped and IMEI checked before they are listed, each with photos and a fair price.' }) as Metadata;
const trail = [['Home', '/'], ['Shop']] as const;

export default async function Shop() {
  const [items, kinds] = await Promise.all([shopList(), shopKinds()]);
  return (
    <Page offers={false} title="Shop used devices" lead="Phones, tablets and laptops, each one inspected, wiped and IMEI checked." trail={trail}>
      {kinds.some((k) => k.open) ? <div className="mb-10"><KindTiles kinds={kinds} title={PICK_TITLE} lead={PICK_LEAD} words={PICK_WORDS} /></div> : null}
      {items.length
        ? <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{items.map((i) => <li key={i.number}><ShopCard item={i} /></li>)}</ul>
        : <div className="text-center py-16 border border-dashed border-border rounded-2xl"><p className="text-lg text-navy mb-2">No devices for sale right now.</p><p className="text-grey-text">We add devices as they pass inspection. Selling one instead? <Link className="underline text-navy" href="/devices">See what we pay</Link>.</p></div>}
      <ShopNewsBox />
      <p className="text-grey-text mt-10">Pick a device and ask to buy it. A person on the team confirms it is yours, how you pay and how you get it. Want to sell a device? <Link className="underline text-navy" href="/#estimator">Get an instant quote</Link>.</p>
      <JsonLd trail={trail} path="/shop" />
    </Page>
  );
}
