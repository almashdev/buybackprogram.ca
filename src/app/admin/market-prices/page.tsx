import { MarketPrices } from '@/features/portal/Market';
import { Head } from '@/features/portal/ui';
import { requireAdmin } from '@/server/staff';

// Admin > Market prices (REQ-106). Sales has the same screen at /staff/market-prices.
export const metadata = { title: 'Market prices', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function MarketPricesPage() {
  await requireAdmin('/admin/market-prices');
  return (<><Head title="Market prices" purpose="What used iPhones sell for, the offer that gives, and what we pay now." /><MarketPrices /></>);
}
