import 'server-only';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { MobileError, type Handler } from '../registry';
import { TOKEN, UUID } from './seller-core';
import { shapeFiles, type SaleFiles } from './seller-files-shape';

// The signed bill of sale and the bulk statement as the https links the site's own PDF routes serve. Those routes use the sale's
// private link token as the key, so the app gets the same link, and only after the database confirms the caller owns the sale:
// the signed-in seller (seller_sale) or the holder of the link token (sale_public). The app opens each in its native PDF viewer.
const out = (s: SaleFiles | null): unknown => shapeFiles(s, env.appUrl) ?? (() => { throw new MobileError('That sale was not found.', 'not_found', 404); })();

export const sellerFileHandlers: Handler[] = [
  { method: 'GET', pattern: '/seller/sales/:id/files', auth: 'seller', perMinute: 30, run: async (c) => (UUID.test(c.params.id!) ? out(await rpc<SaleFiles | null>('seller_sale', { p_seller: c.seller!.id, p_id: c.params.id! })) : out(null)) },
  { method: 'GET', pattern: '/seller/by-link/:token/files', auth: 'public', perMinute: 30, run: async (c) => (TOKEN.test(c.params.token!) ? out(await rpc<SaleFiles | null>('sale_public', { p_token: c.params.token! })) : out(null)) }
];
