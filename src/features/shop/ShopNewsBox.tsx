import { shopNewsForm } from '@/server/shop';
import { ShopNews } from './ShopNews';

/** The form, on a page of the shop. Nothing while it is closed (no mailing address in Settings) or when the read fails. */
export async function ShopNewsBox({ kind, type }: { kind?: string | null; type?: string }) {
  const f = await shopNewsForm();
  return f.open ? <ShopNews kinds={f.kinds} start={kind ?? f.kinds.find((k) => k.type === type)?.code} /> : null;
}
