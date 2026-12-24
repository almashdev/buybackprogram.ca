import Link from 'next/link';
import { dollars } from '@/server/site';
import { shopPath, type ShopItem } from '@/server/shop';

// One device in the shop grid. Fixed square photo box (no layout shift); the condition rides on the photo.
export function ShopCard({ item }: { item: ShopItem }) {
  const spec = [item.storage, item.colour].filter(Boolean).join(', ');
  return (
    <Link href={shopPath(item.number)} className="group block bg-card rounded-xl border border-border overflow-hidden hover:border-amber hover:shadow-md transition-all">
      <div className="aspect-square bg-secondary relative overflow-hidden">
        {item.photos[0]
          // eslint-disable-next-line @next/next/no-img-element -- served by our own route, sized by the box
          ? <img src={`/shop-photo/${item.photos[0]}`} alt={`${item.title}${spec ? `, ${spec}` : ''}`} loading="lazy" decoding="async" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
          : <span className="absolute inset-0 grid place-items-center text-sm text-grey-text">No photo yet</span>}
        <span className="absolute top-2 left-2 bg-card text-navy text-xs font-medium px-2 py-0.5 rounded-full border border-border">{item.condition_label}</span>
        {item.status === 'reserved' ? <span className="absolute top-2 right-2 bg-navy text-white text-xs font-medium px-2 py-0.5 rounded-full">Reserved</span> : null}
      </div>
      <div className="p-4">
        <h2 className="font-semibold text-navy leading-snug">{item.title}</h2>
        {spec ? <p className="text-xs text-grey-text mt-0.5">{spec}</p> : null}
        <p className="mt-3 text-lg font-bold text-navy">{dollars(item.price_cents)} <span className="text-xs font-normal text-grey-text">CAD</span></p>
      </div>
    </Link>
  );
}
