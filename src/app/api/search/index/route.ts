import { NextResponse } from 'next/server';
import { searchItems } from '@/features/search/items';
import { catalogue } from '@/server/site';

// The public search list: pages and every model. No cookies, no personal data; cached for five minutes.
export const dynamic = 'force-dynamic';

export async function GET() {
  const c = await catalogue();
  return NextResponse.json({ items: searchItems(c.types.flatMap((t) => t.models)) }, { headers: { 'cache-control': 'public, max-age=300, stale-while-revalidate=600', 'x-robots-tag': 'noindex' } });
}
