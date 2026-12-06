'use client';
import { useState } from 'react';
import { track, visitorId } from '@/features/track/Beacon';

// The phone number box: under a quote, "Prefer a call?" A mobile number puts a call-back request in the lead pool;
// a person calls within the reply time. "Call me now" rings Sales in the portal at once instead (the hub places the
// call on the shared line); if nobody takes it in time it becomes the same call-back. One box per quote.
export function PhoneBox({ quoteId }: { quoteId?: string }) {
  const [state, setState] = useState<{ done?: string; error?: string; busy?: boolean }>({});
  if (state.done) return <p className="text-white/80 text-sm mt-4" role="status">{state.done}</p>;
  return (
    <form className="mt-4 flex flex-col sm:flex-row gap-2 justify-center" onSubmit={async (e) => {
      e.preventDefault();
      setState({ busy: true });
      const phone = String(new FormData(e.currentTarget).get('phone') ?? '');
      const now = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'now';
      const r = await fetch(now ? '/api/call-now' : '/api/phone-box', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, quote_id: quoteId ?? null, path: location.pathname, vid: visitorId() }) }).catch(() => null);
      const j = (await r?.json().catch(() => null)) as { ok?: boolean; reply_time?: string; error?: string } | null;
      if (j?.ok) { track('contact_click', { via: now ? 'call_now' : 'phone_box' }); setState({ done: now ? 'Thanks. Keep your phone near you: a person calls you in the next few minutes, from a Canadian number.' : `Thanks. A person calls you ${j.reply_time ?? 'soon'}, from a Canadian number.` }); }
      else setState({ error: j?.error ?? 'That did not send. Try again, or use the chat.' });
    }}>
      <label className="sr-only" htmlFor="pb-phone">Mobile number for a call back</label>
      <input id="pb-phone" name="phone" type="tel" required autoComplete="tel" placeholder="Prefer a call? Your mobile number" className="px-4 py-2 rounded-lg text-navy bg-white" />
      <button data-bm="primary" value="now" className="px-4 py-2 rounded-lg bg-amber text-navy font-medium disabled:opacity-60 btn--sm" disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined}>{state.busy ? 'Sending' : 'Call me now'}</button>
      <button value="later" className="px-4 py-2 rounded-lg border border-white/40 text-white font-medium disabled:opacity-60" disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined}>Call me back later</button>
      {state.error ? <p role="alert" className="text-sm text-amber w-full">{state.error}</p> : null}
    </form>
  );
}
