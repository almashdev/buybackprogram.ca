'use client';
import { useActionState, useState } from 'react';
import { sendKept } from './forms';
import { leaveReview, type ReviewState } from './review-action';

// The seller's review: a star rating and a sentence or two. Published as written once a person has looked at it.
export function ReviewForm({ token }: { token: string }) {
  const [state, run, pending] = useActionState(leaveReview, { ok: false, message: '' } as ReviewState);
  const [stars, setStars] = useState(0);
  if (state.ok) return (
    <div role="status" className="rounded-xl bg-navy p-6 text-white"><p className="text-amber text-xl font-semibold mb-2">Thank you.</p>
      <p className="text-white/80">Your review is with us. We publish it as written, with your first name and initial.</p>
      {state.google_url ? <p className="mt-4"><a data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-3 rounded-lg" href={state.google_url} target="_blank" rel="noopener">Also post it on Google</a></p> : null}</div>
  );
  return (
    <form action={run} onSubmit={(e) => sendKept(e, run)} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <fieldset><legend className="block text-sm font-medium text-navy mb-2">Your rating</legend>
        <div className="flex gap-1" role="radiogroup">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="cursor-pointer text-3xl leading-none min-w-11 min-h-11 grid place-items-center">
          <input type="radio" name="rating" value={n} className="sr-only" checked={stars === n} onChange={() => setStars(n)} />
          <span aria-hidden="true" className={n <= stars ? 'text-amber' : 'text-border'}>★</span><span className="sr-only">{n} star{n > 1 ? 's' : ''}</span></label>)}</div></fieldset>
      <div><label htmlFor="rv-body" className="block text-sm font-medium text-navy mb-2">How did it go?</label>
        <textarea id="rv-body" name="body" rows={4} maxLength={2000} className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy" placeholder="The quote, the label, the inspection, the payout: what stood out?" /></div>
      <div className="flex flex-wrap items-center gap-4"><button data-bm="primary" className="bg-amber text-navy font-semibold px-6 py-3 rounded-lg" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Sending' : 'Send my review'}</button>
        {state.message ? <p role="alert" className="text-sm text-destructive">{state.message}</p> : null}</div>
    </form>
  );
}
