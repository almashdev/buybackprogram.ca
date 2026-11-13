import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { SellerForm, input, label } from '@/features/seller/forms';
import { getSeller } from '@/server/seller';

// Seller sign-in: a password, or a link by email (which is also how a forgotten password is replaced).
export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSeller()) redirect('/account');
  const next = (await searchParams).next ?? '';
  return (
    <Page title="Sign in to your account" lead="See your sales, answer an offer and follow your payout." trail={[['Home', '/'], ['Sign in']]}>
      <div className="max-w-[460px] space-y-10">
        <SellerForm use="signIn" button="Sign in" hidden={{ next }}>
          <div><label className={label} htmlFor="si-email">Email address</label><input id="si-email" name="email" type="email" className={input} autoComplete="username" required /></div>
          <div><label className={label} htmlFor="si-pw">Password</label><input id="si-pw" name="password" type="password" className={input} autoComplete="current-password" required /></div>
        </SellerForm>
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-2">No password, or forgot it?</h2><p className="text-sm text-grey-text mb-4">We email you a link that signs you in. It works for 30 minutes.</p>
          <SellerForm use="requestLink" button="Email me a sign-in link" quiet><div><label className={label} htmlFor="ln-email">Email address</label><input id="ln-email" name="email" type="email" className={input} autoComplete="email" required /></div></SellerForm>
          <div className="mt-4"><SellerForm use="requestLink" button="Email me a link to choose a new password" quiet hidden={{ purpose: 'reset' }}><div><label className="sr-only" htmlFor="rs-email">Email address for the password link</label><input id="rs-email" name="email" type="email" className={input} autoComplete="email" placeholder="Email address" required /></div></SellerForm></div></section>
        <p className="text-sm text-grey-text">An account is made for you when you accept an offer. Have a private link from one of our emails? It opens your sale without signing in. <Link className="underline" href="/#estimator">Get a quote</Link></p>
      </div>
    </Page>
  );
}
