import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { SellerForm } from '@/features/seller/forms';
import { input, label } from '@/features/seller/styles';
import { rpc } from '@/server/db';

const PURPOSE: Record<string, 'sign_in' | 'reset' | 'set_password'> = { in: 'sign_in', reset: 'reset', set: 'set_password' };
// The page an emailed account link opens. Nothing happens until the button is pressed, so a mail scanner that opens
// the link does not use it up.
export default async function LinkPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ p?: string }> }) {
  const { token } = await params;
  const purpose = PURPOSE[(await searchParams).p ?? 'in'] ?? 'sign_in';
  const good = /^[0-9a-f]{32,80}$/.test(token) && (await rpc<boolean>('seller_link_peek', { p_token: token, p_purpose: purpose }));
  const title = purpose === 'sign_in' ? 'Sign in' : purpose === 'reset' ? 'Choose a new password' : 'Set up your account';
  return (
    <Page offers={false} title={title} trail={[['Home', '/'], [title]]}>
      <div className="max-w-[28.75rem]">
        {!good ? <><p className="text-grey-text mb-4">This link has been used or has run out. Links work once, for a short time.</p><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/account/sign-in">Get a new link</Link></>
          : <SellerForm use="openLink" button={purpose === 'sign_in' ? 'Sign me in' : 'Save and sign in'} hidden={{ _token: token, _purpose: purpose }}>
            {purpose !== 'sign_in' ? <div><label className={label} htmlFor="np">Choose a password (10 characters or more)</label><input id="np" name="password" type="password" className={input} autoComplete="new-password" minLength={10} required /></div> : <p className="text-grey-text">Press the button to open your account.</p>}
          </SellerForm>}
      </div>
    </Page>
  );
}
