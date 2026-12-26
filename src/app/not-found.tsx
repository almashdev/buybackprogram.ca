import Link from 'next/link';
import { Footer, Navigation } from '@/components/Chrome';

export const metadata = { title: 'Page not found | BuyBack Program', robots: { index: false, follow: true } };
export default function NotFound() {
  return (
    <>
      <Navigation />
      <main className="bg-navy min-h-[70vh] pt-[140px] pb-20 px-6 text-center">
        <h1 className="font-[var(--font-clash)] text-white text-4xl font-semibold mb-4">We could not find that page</h1>
        <p className="text-white/70 mb-8">The address may have changed. These pages will help.</p>
        <p className="flex flex-wrap justify-center gap-4"><Link data-bm="primary" className="inline-flex items-center min-h-11 bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/#estimator">Get a quote</Link><Link className="inline-flex items-center min-h-11 border border-white text-white font-semibold px-6 py-3 rounded-lg" href="/devices">Devices we buy</Link></p>
      </main>
      <Footer />
    </>
  );
}
