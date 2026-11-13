import Link from 'next/link';
import type { Metadata } from 'next';
import { Wordmark } from '@/components/Chrome';

export const metadata: Metadata = { title: 'Staff sign-in | BuyBack Program', robots: { index: false, follow: false } };
// Staff sign in through the Almash hub (single sign-on with two-step sign-in). Sellers need no account in release 1.
export default function SignIn() {
  return (
    <main className="min-h-screen bg-navy grid place-items-center px-6 text-center">
      <div><Link href="/" aria-label="BuyBack Program home" className="inline-block mb-8"><Wordmark /></Link>
        <h1 className="font-[var(--font-clash)] text-white text-3xl font-semibold mb-3">Staff sign-in</h1>
        <p className="text-white/70 mb-8 max-w-sm">Staff sign in through the Almash hub with two-step sign-in.</p>
        {/* a route handler that redirects to the hub: a full navigation, not a client transition */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/sso/start">Sign in through the hub</a>
        <p className="text-white/60 text-sm mt-8">Selling a device? <Link className="underline" href="/#estimator">Get a quote</Link>. No account needed.</p></div>
    </main>
  );
}
