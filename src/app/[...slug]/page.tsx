import { notFound, permanentRedirect } from 'next/navigation';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Page not found | BuyBack Program', robots: { index: false, follow: true } };
// Any address no page answers: a saved redirect (Admin > Search) sends it on permanently; otherwise a real 404.
export default async function CatchAll({ params }: { params: Promise<{ slug: string[] }> }) {
  const path = '/' + (await params).slug.join('/');
  if (path.length <= 200 && /^\/[a-z0-9/_.-]+$/i.test(path)) {
    const to = await rpc<string | null>('redirect_for', { p_path: path }).catch(() => null);
    if (to) permanentRedirect(to);
  }
  notFound();
}
