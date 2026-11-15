import { Page } from '@/components/Chrome';
import { SellerForm, input, label, type Method } from '@/features/seller/forms';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { AppAlertsCard } from '@/features/push/AppAlertsCard';
import { AppUnlockCard } from '@/features/app-shell/AppUnlockCard';

interface Home { email: string; phone: string | null; payout_method: string | null; payout_detail: string | null; methods: Method[]; address: Record<string, string | null> }
export default async function Profile() {
  const me = await requireSeller('/account/profile');
  const h = await rpc<Home>('seller_home', { p_seller: me.id });
  return (
    <Page title="Payout details and password" trail={[['Home', '/'], ['Your account', '/account'], ['Profile']]}>
      <div className="max-w-[520px] space-y-10">
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">How you are paid</h2>
          <SellerForm use="saveProfile" button="Save payout details" money>
            <div><label className={label} htmlFor="pm">Payout method</label><select id="pm" name="payout_method" className={input} defaultValue={h.payout_method ?? h.methods[0]?.id}>{h.methods.map((m) => <option key={m.id} value={m.id}>{m.label.charAt(0).toUpperCase() + m.label.slice(1)}</option>)}</select></div>
            <div><label className={label} htmlFor="pd">Email address for an e-Transfer (or the wallet address for crypto)</label><input id="pd" name="payout_detail" className={input} defaultValue={h.payout_method === 'cheque' ? '' : h.payout_detail ?? ''} maxLength={160} /></div>
            <div><label className={label} htmlFor="ph">Mobile number (optional, for a text when something needs your answer soon)</label><input id="ph" name="phone" className={input} defaultValue={h.phone ?? ''} maxLength={20} autoComplete="tel" /></div>
          </SellerForm>
          <p className="text-sm text-grey-text mt-3">When payout details change we email you, and any payout in progress is checked again before it is sent.</p></section>
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">{me.has_password ? 'Change your password' : 'Choose a password'}</h2>
          <SellerForm use="changePassword" button="Save password" quiet><div><label className={label} htmlFor="npw">New password (10 characters or more)</label><input id="npw" name="password" type="password" className={input} autoComplete="new-password" minLength={10} required /></div></SellerForm></section>
        <AppAlertsCard />
        <AppUnlockCard />
        <section><h2 className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">Delete your account</h2><p className="text-sm text-grey-text mb-3">This removes your name, contact details, payout details and photos. Records of completed sales are kept without them, as the law requires. An account with a sale in progress cannot be deleted yet.</p>
          <SellerForm use="deleteAccount" button="Delete my account" quiet confirm="Delete your account for good?"><div><label className={label} htmlFor="del">Type the word delete to confirm</label><input id="del" name="confirm" className={input} autoComplete="off" /></div></SellerForm></section>
      </div>
    </Page>
  );
}
