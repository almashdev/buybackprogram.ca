import { MarketPrices } from '@/features/portal/Market';
import { Head } from '@/features/portal/ui';
import { requireSales } from '@/server/staff';

// Sales > Market prices (REQ-106). Admin has the same screen at /admin/market-prices.
export const metadata = { title: 'Market prices', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function MarketPricesPage() {
  await requireSales();
  return (<><Head title="Market prices" purpose="What used iPhones sell for on the market, the offer and listing price that gives, and the price we pay now." /><MarketPrices /></>);
}
