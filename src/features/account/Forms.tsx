'use client';
import { useActionState } from 'react';
import { CopyTag } from '@/features/onboarding/CopyTag';
import { clearMoneyCodes, makePhoneKey, makeScriptKey, moneyCodes, type KeyState, type MoneyState } from './actions';

const End = ({ label, pending, error, danger }: { label: string; pending: boolean; error: string; danger?: boolean }) => (
  <span className="pf__end"><button className={`pb ${danger ? 'pb--danger btn--sm' : 'pb--primary'}`} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Working' : label}</button>
    {error ? <span role="alert" className="pf__err">{error}</span> : null}</span>);

/** A key for the person's own phone, shown once. */
export function PhoneKeyForm() {
  const [s, act, pending] = useActionState<KeyState, FormData>(makePhoneKey, { message: '' });
  return (<>
    <form action={act} className="pf"><label className="pl" htmlFor="pk-l">Name of the phone</label><input id="pk-l" name="label" className="pi" minLength={2} maxLength={80} placeholder="My iPhone" required /><End label="Make my phone key" pending={pending} error={s.message} /></form>
    {s.token ? <div role="status" style={{ marginTop: '.75rem', overflowWrap: 'anywhere' }}><p className="pm">Copy the key now: it is not shown again. In the BuyBack Program app, open More, Staff sign-in, paste it and press Sign in. Never send it to anyone.</p><CopyTag tag={s.token} label="Copy the key" /></div> : null}
  </>);
}

/** Admin: a key for a script, shown once. */
export function ScriptKeyForm() {
  const [s, act, pending] = useActionState<KeyState, FormData>(makeScriptKey, { message: '' });
  return (<>
    <form action={act} className="pf"><label className="pl" htmlFor="k-l">Name</label><input id="k-l" name="label" className="pi" minLength={2} maxLength={80} placeholder="Weekly report sheet" required />
      <label className="pl" htmlFor="k-s">It may</label><select id="k-s" name="scope" className="pi" defaultValue="read"><option value="read">Read only</option><option value="write">Read and change (each change previewed first)</option></select>
      <End label="Make the key" pending={pending} error={s.message} /></form>
    {s.token ? <div role="status" style={{ marginTop: '.75rem', overflowWrap: 'anywhere' }}><p className="pm">Made. Copy the key now, it is not shown again.</p><CopyTag tag={s.token} label="Copy the key" /></div> : null}
  </>);
}

/** The person's own authenticator for money actions in the app: the secret once, then a right code keeps it. */
export function MoneyCodesForm() {
  const [s, act, pending] = useActionState<MoneyState, FormData>(moneyCodes, { message: '' });
  if (s.done) return <p role="status" className="pf__ok">{s.message}</p>;
  if (!s.setup) return <form action={act} className="pf"><End label="Set up my money codes" pending={pending} error={s.message} /></form>;
  const { secret, qr } = s.setup;
  return (
    <form action={act} className="pf">
      <p className="pm">1. In your authenticator app, add an account and scan this code. On the same phone, copy the setup key instead. It is shown only now.</p>
      <svg role="img" aria-label="QR code for your authenticator app" viewBox={`0 0 ${qr.size} ${qr.size}`} width="180" height="180" style={{ background: '#fff' }} shapeRendering="crispEdges"><path d={qr.d} fill="#000" /></svg>
      <CopyTag tag={secret} label="Copy the setup key" />
      <input type="hidden" name="secret" value={secret} />
      <label className="pl" htmlFor="mc-c">2. Type the 6-digit code it shows</label><input id="mc-c" name="code" className="pi" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
      <End label="Confirm the code" pending={pending} error={s.message} />
    </form>
  );
}

/** Admin, Staff access: clear the money codes of a person who lost their phone. */
export function ClearCodes({ id }: { id: string }) {
  const [s, act, pending] = useActionState(clearMoneyCodes, { ok: false, message: '' });
  return <form action={act} className="pf pf--inline" onSubmit={(e) => { if (!window.confirm('Clear the money codes of this person? They cannot send money from the app until they set up new ones.')) e.preventDefault(); }}>
    <input type="hidden" name="staff_id" value={id} /><End label="Clear" pending={pending} error={s.message} danger /></form>;
}
