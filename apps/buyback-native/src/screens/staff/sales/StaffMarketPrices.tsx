import { AdminScreen } from '../../admin/AdminScreen';

/** /staff/market-prices: the same page model as Admin > Market prices (GET /admin/page/market-prices); the database lets Sales read it and pin. */
export function StaffMarketPrices() { return <AdminScreen pageKey="market-prices" />; }
