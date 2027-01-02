import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { SellerForm, type Method } from '@/features/seller/forms';
import { input, label } from '@/features/seller/styles';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { AppAlertsCard } from '@/features/push/AppAlertsCard';
import { AppUnlockCard } from '@/features/app-shell/AppUnlockCard';

interface Home { name: string | null; email: string; phone: string | null; payout_method: string | null; payout_detail: string | null; methods: Method[]; address: Record<string, string | null>; bank: { last4: string; verified: boolean } | null }
export default async function Profile() {
  const me = await requireSeller('/account/profile');
  const h = await rpc<Home>('seller_home', { p_seller: me.id });
  return (
    <Page offers={false} title="Payout details and password" trail={[['Home', '/'], ['Your account', '/account'], ['Profile']]}>
      <div className="max-w-[32.5rem] space-y-10">
        <section id="name"><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">Your name</h2>
          <SellerForm use="saveName" button="Save my name" quiet keep><div><label className={label} htmlFor="nm">First and last name, as on your ID</label><input id="nm" name="name" className={input} defaultValue={h.name ?? ''} maxLength={120} autoComplete="name" required /></div></SellerForm>
          <p className="text-sm text-grey-text mt-3">It has to match your photo ID and your signature. After a change we look at your ID again before we pay you, and may ask you to sign again.</p></section>
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">How you are paid</h2>
          <SellerForm use="saveProfile" button="Save payout details" money>
            <div><label className={label} htmlFor="pm">Payout method</label><select id="pm" name="payout_method" className={input} defaultValue={h.payout_method ?? h.methods[0]?.id}>{h.methods.map((m) => <option key={m.id} value={m.id}>{m.label.charAt(0).toUpperCase() + m.label.slice(1)}</option>)}</select></div>
            <div><label className={label} htmlFor="pd">{h.methods.some((m) => m.id === 'crypto') ? 'Email address for an e-Transfer (or the wallet address for crypto)' : 'Email address for the e-Transfer'}</label><input id="pd" name="payout_detail" className={input} defaultValue={h.payout_method === 'cheque' ? '' : h.payout_detail ?? ''} maxLength={160} /></div>
            <div><label className={label} htmlFor="ph">Mobile number (optional, for a text when something needs your answer soon)</label><input id="ph" name="phone" className={input} defaultValue={h.phone ?? ''} maxLength={20} autoComplete="tel" /></div>
          </SellerForm>
          <p className="text-sm text-grey-text mt-3">When payout details change we email you, and any payout in progress is checked again before it is sent.</p></section>
        {(h.methods.some((m) => m.id === 'bank') || h.bank) && (
          <section id="bank"><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">Direct deposit to your bank account</h2>
            {h.bank && <p className="text-sm text-navy mb-3" data-testid="bank-on-file">On file: account ending {h.bank.last4}. {h.bank.verified ? 'Confirmed.' : 'We will call you to confirm it before we pay to it.'}</p>}
            <SellerForm use="saveBank" button={h.bank ? 'Replace the bank account' : 'Save the bank account'} money>
              <div><label className={label} htmlFor="bh">Name on the account</label><input id="bh" name="holder" className={input} maxLength={120} autoComplete="name" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={label} htmlFor="bi">Institution number</label><input id="bi" name="institution_no" className={input} inputMode="numeric" pattern="[0-9]{3}" maxLength={3} required /></div>
                <div><label className={label} htmlFor="bt">Transit number</label><input id="bt" name="transit_no" className={input} inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required /></div>
              </div>
              <div><label className={label} htmlFor="ba">Account number</label><input id="ba" name="account_no" className={input} inputMode="numeric" pattern="[0-9 ]{7,15}" maxLength={15} autoComplete="off" required /></div>
            </SellerForm>
            <p className="text-sm text-grey-text mt-3">The numbers are on a void cheque or in your banking app. Saving makes direct deposit how you are paid. We keep the account number encrypted and only ever show its last four digits.</p></section>)}
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">{me.has_password ? 'Change your password' : 'Choose a password'}</h2>
          <SellerForm use="changePassword" button="Save password" quiet><div><label className={label} htmlFor="npw">New password (10 characters or more)</label><input id="npw" name="password" type="password" className={input} autoComplete="new-password" minLength={10} required /></div></SellerForm></section>
        <section id="emails"><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">Emails and texts</h2><p className="text-sm text-grey-text">Choose which emails and texts you get: <Link className="underline text-navy" href="/account/emails">your choices</Link>.</p></section>
        <AppAlertsCard />
        <AppUnlockCard />
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">Delete your account</h2><p className="text-sm text-grey-text mb-3">This removes your name, contact details, payout details and photos. Records of completed sales are kept without them, as the law requires. An account with a sale in progress cannot be deleted yet.</p>
          <SellerForm use="deleteAccount" button="Delete my account" quiet confirm="Delete your account for good?"><div><label className={label} htmlFor="del">Type the word delete to confirm</label><input id="del" name="confirm" className={input} autoComplete="off" /></div></SellerForm></section>
      </div>
    </Page>
  );
}
