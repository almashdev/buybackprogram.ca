import Link from 'next/link';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { redirect } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { SellerForm } from '@/features/seller/forms';
import { input, label } from '@/features/seller/styles';
import { getSeller } from '@/server/seller';
import { rpc } from '@/server/db';
import { customerSignInNotice } from '@almash/kit/customer-login';
import { AlmashSignInButton } from '@almash/kit/customer-login/button';
import { almashReady } from '@/server/almash-login';
import { googleReady } from '@/integrations/google/oauth';

// Seller sign-in: a password, or a link by email (which is also how a forgotten password is replaced).
export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; google?: string; almash?: string }> }) {
  if (await getSeller()) redirect('/account');
  const sp = await searchParams, next = String(sp.next ?? '');
  const m = await rpc<{ google: boolean; phone: boolean; almash: boolean }>('signin_methods').catch(() => ({ google: false, phone: false, almash: false }));
  const google = m.google && googleReady(), almash = m.almash && almashReady(), notice = customerSignInNotice(sp.almash);
  return (
    <Page offers={false} title="Sign in to your account" lead="See your sales, answer an offer and follow your payout." trail={[['Home', '/'], ['Sign in']]}>
      <div className="max-w-[28.75rem] space-y-10">
        {notice ? <p role="status" className="rounded-lg border border-amber bg-amber/10 p-4 text-navy text-sm">{notice}</p> : null}
        {almash ? <AlmashSignInButton next={next} className="inline-flex w-full justify-center items-center border border-navy text-navy font-semibold px-5 py-3 rounded-lg" /> : null}
        {google ? <div><a href={`/account/sign-in/google${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="inline-flex w-full justify-center items-center gap-2 border border-navy text-navy font-semibold px-5 py-3 rounded-lg">Continue with Google</a>
          {sp.google ? <p role="alert" className="text-sm text-destructive mt-2">{String(sp.google).slice(0, 200)}</p> : null}</div> : null}
        <SellerForm use="signIn" button="Sign in" hidden={{ next }}>
          <div><label className={label} htmlFor="si-email">Email address</label><input id="si-email" name="email" type="email" className={input} autoComplete="username" required /></div>
          <div><label className={label} htmlFor="si-pw">Password</label><input id="si-pw" name="password" type="password" className={input} autoComplete="current-password" required /></div>
        </SellerForm>
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-2">No password, or forgot it?</h2><p className="text-sm text-grey-text mb-4">We email you a link that signs you in. It works for 30 minutes.</p>
          <SellerForm use="requestLink" button="Email me a sign-in link" quiet><div><label className={label} htmlFor="ln-email">Email address</label><input id="ln-email" name="email" type="email" className={input} autoComplete="email" required /><AppleRelayNote inputId="ln-email" className="text-xs text-gray-600" /></div></SellerForm>
          <div className="mt-4"><SellerForm use="requestLink" button="Email me a link to choose a new password" quiet hidden={{ purpose: 'reset' }}><div><label className="sr-only" htmlFor="rs-email">Email address for the password link</label><input id="rs-email" name="email" type="email" className={input} autoComplete="email" placeholder="Email address" required /></div></SellerForm></div></section>
        {m.phone ? <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-2">Sign in with a code by text</h2><p className="text-sm text-grey-text mb-4">For the mobile number you saved under Profile. The code works for a few minutes.</p>
          <SellerForm use="phoneCodeStart" button="Text me a code" quiet><div><label className={label} htmlFor="pc-phone">Mobile number</label><input id="pc-phone" name="phone" type="tel" className={input} autoComplete="tel" required /></div></SellerForm>
          <div className="mt-4"><SellerForm use="phoneCodeVerify" button="Sign in with the code" hidden={{ next }}>
            <div><label className={label} htmlFor="pv-phone">Mobile number</label><input id="pv-phone" name="phone" type="tel" className={input} autoComplete="tel" required /></div>
            <div><label className={label} htmlFor="pv-code">Six-digit code</label><input id="pv-code" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className={input} autoComplete="one-time-code" required /></div></SellerForm></div></section> : null}
        <p className="text-sm text-grey-text">An account is made for you when you accept an offer. Have a private link from one of our emails? It opens your sale without signing in. <Link className="underline" href="/#estimator">Get a quote</Link></p>
      </div>
    </Page>
  );
}
