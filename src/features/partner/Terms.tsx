'use client';
import { useActionState, useState } from 'react';
import { sendKept } from '@/features/seller/forms';
import { input, label } from '@/features/seller/styles';
import { partnerAct, type PartnerState } from './actions';
import { signMissing, TERMS_BOX } from './words';

const START: PartnerState = { ok: false, message: '' };
const Said = ({ s }: { s: PartnerState }) => (s.message ? <p role={s.ok ? 'status' : 'alert'} className={`text-sm ${s.ok ? 'text-emerald-700' : 'text-destructive'}`}>{s.message}</p> : null);
/** The terms and the signature under them: the name, the role and the box. What is missing stands beside the button. */
export function SignTerms({ token, body, sha256, consent }: { token: string; body: string; sha256: string; consent: string }) {
  const [state, run, pending] = useActionState(partnerAct, START), [missing, setMissing] = useState<string[]>([]);
  function check(e: React.FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), out = signMissing({ name: String(f.get('name') ?? ''), title: String(f.get('title') ?? ''), agree: f.get('agree') === 'on' });
    setMissing(out);
    if (out.length) e.preventDefault(); else sendKept(e, run);
  }
  return (
    <form action={run} onSubmit={check} className="space-y-4" noValidate>
      <input type="hidden" name="_token" value={token} /><input type="hidden" name="_action" value="sign" /><input type="hidden" name="sha256" value={sha256} />
      <div className="max-h-96 overflow-y-auto rounded-lg border border-border p-4" tabIndex={0} role="region" aria-label="The text of the terms" translate="no"><p className="whitespace-pre-wrap text-sm text-navy">{body}</p></div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div><label className={label} htmlFor="pt-name">Full legal name (this is your signature)</label><input id="pt-name" name="name" className={input} autoComplete="name" maxLength={120} /></div>
        <div><label className={label} htmlFor="pt-title">Your role at the business (for example Owner)</label><input id="pt-title" name="title" className={input} autoComplete="organization-title" maxLength={80} /></div>
      </div>
      <label className="flex gap-3 text-sm text-navy"><input type="checkbox" name="agree" /> <span>{TERMS_BOX} {consent}</span></label>
      <div className="flex flex-wrap items-center gap-4"><button className="bg-amber text-navy font-semibold px-6 py-3 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Signing' : 'Sign the terms'}</button>
        <div>{missing.length ? <div role="alert"><ul className="text-sm text-destructive">{missing.map((x) => <li key={x}>{x}</li>)}</ul></div> : <Said s={state} />}</div></div>
    </form>
  );
}
export function EndPartnership({ token, button, confirm }: { token: string; button: string; confirm: string }) {
  const [state, run, pending] = useActionState(partnerAct, START);
  return (
    <form action={run} onSubmit={(e) => { if (window.confirm(confirm)) sendKept(e, run); else e.preventDefault(); }} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="_token" value={token} /><input type="hidden" name="_action" value="end" />
      <button className="border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Working' : button}</button><Said s={state} />
    </form>
  );
}
