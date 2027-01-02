'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { StreetInput, usePostalFill } from '@/features/forms/AddressFill';
import { input, label } from './styles';
import type { Saved } from './SaleView';
import { acceptNow, birthdaySave, changePassword, deleteAccount, phoneCodeStart, phoneCodeVerify, requestLink, saveBank, saveName, saveProfile, sellerAct, signIn, openLink, stopWatch, type SellerState } from './actions';

const START: SellerState = { ok: false, message: '' };
const primary = 'bg-amber text-navy font-semibold px-6 py-3 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60';
const ghost = 'border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60';
/** Deletes the account. Photos still waiting on this device go first. */
async function gone(s: SellerState, f: FormData): Promise<SellerState> {
  if (String(f.get('confirm') ?? '').trim().toLowerCase() === 'delete') await (await import('@/features/uploads/boxes')).forget('seller', 'link');
  return deleteAccount(s, f);
}
const ACTIONS = { act: sellerAct, acceptNow, signIn, requestLink, openLink, saveProfile, saveName, saveBank, changePassword, deleteAccount: gone, phoneCodeStart, phoneCodeVerify, birthdaySave, stopWatch } as const;
export interface Target { token?: string; id?: string }
/** Sends the form without React's own reset after it: a refusal keeps every word that was typed. */
export const sendKept = (e: React.FormEvent<HTMLFormElement>, run: (f: FormData) => void) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); };
const Msg = ({ s }: { s: SellerState }) => (s.message ? <p role={s.ok ? 'status' : 'alert'} className={`text-sm ${s.ok ? 'text-emerald-700' : 'text-destructive'}`}>{s.message}</p> : null);
function Hidden({ t, action }: { t?: Target; action?: string }) {
  return <>{action ? <input type="hidden" name="_action" value={action} /> : null}{t?.token ? <input type="hidden" name="_token" value={t.token} /> : null}{t?.id ? <input type="hidden" name="_id" value={t.id} /> : null}</>;
}
/** A seller form: one of the server actions, optional sale target, inputs as children. The answer shows by the button. */
export function SellerForm({ use, action, target, hidden = {}, button, children, quiet, confirm, money, keep }: { keep?: boolean; use: keyof typeof ACTIONS; action?: string; target?: Target; hidden?: Record<string, string>; button: string; children?: React.ReactNode; quiet?: boolean; confirm?: string; money?: boolean }) {
  const [state, run, pending] = useActionState(ACTIONS[use], START);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && !keep) ref.current?.reset(); }, [state, keep]);
  return (
    // money: a payout form is never machine-translated (a translator rewrites the fields and React loses them, release 46)
    <form ref={ref} action={run} className="space-y-4" translate={money ? 'no' : undefined} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); else sendKept(e, run); }}>
      <Hidden t={target} action={action} />{Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3"><button className={quiet ? ghost : primary} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Working' : button}</button><Msg s={state} /></div>
    </form>
  );
}

const PROVINCES = ['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE', 'NT', 'YT', 'NU'];
export interface Method { id: string; label: string; detail_label: string | null }
// Accept and sign on one page. It lists what is missing beside the button and keeps what was typed. again: the same
// form without the way to send and to be paid, for a bill of sale that is signed once more (0179).
export function AcceptForm({ again, target, bulk, company, price, methods, route, dropoff, email, billText, saved }: { again?: boolean; saved?: Saved | null; target: Target; bulk?: boolean; company?: string | null; price: string; methods: Method[]; route: string | null; dropoff: boolean; email: string | null; billText: string }) {
  const [state, run, pending] = useActionState(sellerAct, START);
  const [missing, setMissing] = useState<string[]>([]);
  const [method, setMethod] = useState(methods.find((x) => x.id === saved?.payout_method)?.id ?? methods[0]?.id ?? '');
  const postalFill = usePostalFill();
  const [way, setWay] = useState(route === 'dropoff' && dropoff ? 'dropoff' : 'mail');
  const m = methods.find((x) => x.id === method), addr = saved?.address;
  function check(e: React.FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? '').trim(); const out: string[] = [];
    if (v('name').split(/\s+/).length < 2) out.push('Your full legal name');
    if (bulk && v('signer_title').length < 2) out.push('Your role at the company');
    if (!v('line1')) out.push('Street address');
    if (!v('city')) out.push('City');
    if (!/^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/.test(v('postal'))) out.push('Postal code');
    if (!email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v('email'))) out.push('Email address');
    if (m?.detail_label && !v('payout_detail')) out.push(m.detail_label);
    if (method === 'cash' && !bulk && v('route') !== 'dropoff') out.push('Drop-off (cash is paid at drop-off only)');
    if (['d_owner', 'd_not_stolen', 'd_signed_out', 'd_truthful'].some((k) => f.get(k) !== 'on')) out.push('Each of the four declarations');
    setMissing(out);
    if (out.length) e.preventDefault(); else sendKept(e, run);
  }
  return (
    <form action={run} onSubmit={check} className="space-y-5" noValidate translate="no">
      <Hidden t={target} action={again ? 'sign_again' : 'accept'} />
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2"><label className={label} htmlFor="a-name">{again ? 'Your name as on your account (this is your signature)' : 'Full legal name (this is your signature)'}</label><input id="a-name" name="name" className={input} autoComplete="name" maxLength={120} defaultValue={saved?.name ?? ''} /></div>
        {bulk ? <div className="sm:col-span-2"><label className={label} htmlFor="a-title">{`Your role at ${company ?? 'the company'} (for example Office manager or IT lead)`}</label><input id="a-title" name="signer_title" className={input} autoComplete="organization-title" maxLength={80} /></div> : null}
        {!email ? <div className="sm:col-span-2"><label className={label} htmlFor="a-email">Email address</label><input id="a-email" name="email" type="email" className={input} autoComplete="email" /><AppleRelayNote inputId="a-email" className="text-xs text-gray-600" /></div> : null}
        <div className="sm:col-span-2"><label className={label} htmlFor="a-line1">{bulk ? 'Company street address' : 'Street address'}</label><StreetInput id="a-line1" className={input} maxLength={120} defaultValue={addr?.line1 ?? ''} /></div>
        <div><label className={label} htmlFor="a-city">City</label><input id="a-city" name="city" className={input} autoComplete="address-level2" maxLength={80} defaultValue={addr?.city ?? ''} /></div>
        <div className="grid grid-cols-2 gap-3"><div><label className={label} htmlFor="a-prov">Province</label><select id="a-prov" name="province" className={input} defaultValue={PROVINCES.includes(addr?.province as never) ? addr!.province! : 'ON'} autoComplete="address-level1">{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label className={label} htmlFor="a-postal">Postal code</label><input id="a-postal" name="postal" className={input} autoComplete="postal-code" maxLength={7} onBlur={postalFill} defaultValue={addr?.postal ?? ''} /></div></div>
      </div>
      {again ? null : bulk ? <input type="hidden" name="route" value="" /> : dropoff ? <fieldset><legend className={label}>How you will get it to us</legend><div className="flex flex-wrap gap-4 text-sm text-navy">
        <label className="flex items-center gap-2"><input type="radio" name="route" value="mail" checked={way === 'mail'} onChange={() => setWay('mail')} /> Mail it in with our prepaid label</label>
        <label className="flex items-center gap-2"><input type="radio" name="route" value="dropoff" checked={way === 'dropoff'} onChange={() => setWay('dropoff')} /> Drop it off</label></div></fieldset> : <input type="hidden" name="route" value="mail" />}
      {again ? null : <div className="grid sm:grid-cols-2 gap-4">
        <div><label className={label} htmlFor="a-method">How you want to be paid</label><select id="a-method" name="payout_method" className={input} value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((x) => <option key={x.id} value={x.id}>{x.label.charAt(0).toUpperCase() + x.label.slice(1)}</option>)}</select></div>
        {m?.detail_label ? <div><label className={label} htmlFor="a-detail">{m.detail_label}</label><input id="a-detail" name="payout_detail" className={input} key={m.id} defaultValue={m.id === saved?.payout_method && saved.payout_detail ? saved.payout_detail : m.id === 'etransfer' ? email ?? '' : ''} maxLength={160} /></div> : null}
      </div>}
      <details className="rounded-lg border border-border p-4"><summary className="cursor-pointer font-semibold text-navy text-sm">{bulk ? 'Read the bulk sale agreement' : 'Read the bill of sale'}</summary><pre className="whitespace-pre-wrap text-xs text-grey-text mt-3 font-sans">{billText}</pre></details>
      <fieldset className="space-y-2 text-sm text-navy"><legend className={label}>I declare that</legend>
        <label className="flex gap-3 py-0.5"><input type="checkbox" name="d_owner" /> {bulk ? 'The company owns these devices, or has the right to sell them, and none is under a loan, lease or financing plan. I have the authority to sell them for the company.' : 'I own this device, or have the right to sell it, and nobody else has a claim on it (no loan, lease or payment plan).'}</label>
        <label className="flex gap-3 py-0.5"><input type="checkbox" name="d_not_stolen" /> {bulk ? 'None is reported lost or stolen.' : 'It is not reported lost or stolen.'}</label>
        <label className="flex gap-3 py-0.5"><input type="checkbox" name="d_signed_out" /> {bulk ? 'Each device will be removed from every account and from company device management, with activation lock off and erased, before it is collected.' : 'I have signed out of my accounts, switched off any activation lock and erased it, or I will before I send it.'}</label>
        <label className="flex gap-3 py-0.5"><input type="checkbox" name="d_truthful" /> {bulk ? 'The device list is true, and I accept the bulk sale agreement above for the company.' : 'What I told you about the device is true, and I accept the bill of sale above.'}</label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4"><button className={primary} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Signing' : again ? 'Sign again' : `Accept ${price} and sign`}</button>
        <div>{missing.length ? <div role="alert"><ul className="text-sm text-destructive">{missing.map((x) => <li key={x}>{x} is missing.</li>)}</ul></div> : <Msg s={state} />}</div></div>
    </form>
  );
}

