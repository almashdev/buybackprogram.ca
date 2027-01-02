'use client';
import { startTransition, useActionState } from 'react';
import { saveInvestorEmails, saveSellerEmails, saveStaffEmails, type Said } from './actions';
import { ALWAYS_TITLE, ALWAYS_WORDS, chosen, fixed, shown, switches, type Audience, type Choice } from './model';

// One form on three pages (the seller's account, the staff account, the investor portal): the same rows, each page's own classes.
type Look = { form: string; list: string; row: string; words: string; label: string; quiet: string; boxes: string; box: string; input: string; h: string; button: string; ok: string; bad: string };
const LOOKS: Record<'seller' | 'investor' | 'staff', Look> = {
  seller: { form: 'space-y-4', list: 'divide-y divide-border rounded-xl border border-border bg-card px-5', row: 'py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2', words: 'min-w-0 flex-[1_1_16rem]', label: 'block font-semibold text-navy', quiet: 'block text-sm text-grey-text', boxes: 'flex gap-5',
    box: 'inline-flex min-h-11 items-center gap-2 text-navy', input: 'h-5 w-5', h: 'font-[var(--font-clash)] text-navy text-xl font-semibold mt-8', button: 'bg-amber text-navy font-semibold px-6 py-3 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60', ok: 'text-sm text-emerald-700', bad: 'text-sm text-destructive' },
  investor: { form: 'lr-form', list: 'lr-list', row: 'lr-row', words: '', label: '', quiet: 'lr-small lr-muted', boxes: '', box: 'lr-check', input: '', h: 'lr-h3', button: 'lr-btn', ok: 'lr-small', bad: 'lr-note lr-bad' },
  staff: { form: 'pf', list: 'pmail', row: 'pmail__r', words: 'pmail__w', label: 'pmail__l', quiet: 'pm', boxes: 'pmail__b', box: 'pmail__c', input: '', h: 'pmail__h', button: 'pb pb--primary btn--sm', ok: 'pf__ok', bad: 'pf__err' }
};
const SAVE = { seller: saveSellerEmails, investor: saveInvestorEmails, staff: saveStaffEmails };
const START: Said = { ok: false, message: '' };

const Words = ({ r, k }: { r: Choice; k: Look }) => <span className={k.words}><strong className={k.label}>{r.label}</strong> <span className={k.quiet}>{r.help}</span></span>;
export function ChoiceForm({ who, audience = who, rows }: { who: keyof typeof SAVE; audience?: Audience; rows: Choice[] }) {
  const [state, run, pending] = useActionState(SAVE[who], START);
  const k = LOOKS[who];
  return (
    <>
      <form action={run} className={k.form} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }}>
        <ul className={k.list}>{chosen(rows).map((r) => (
          <li key={r.code} className={k.row} data-choice={r.code}><Words r={r} k={k} />
            {r.stop ? <span className={k.quiet}>{`Off. ${r.stop}`}</span>
              : <span className={k.boxes}>{switches(r).map((s) => <label key={s.key} className={k.box}><input type="hidden" name="shown" value={shown(s)} /><input type="checkbox" name={s.key} defaultChecked={s.on} className={k.input} aria-label={`${r.label}, ${s.word.toLowerCase()}`} /> {s.word}</label>)}</span>}</li>))}</ul>
        <span className={who === 'staff' ? 'pf__end' : 'flex flex-wrap items-center gap-3'}><button data-bm="primary" className={k.button} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Working' : 'Save my choices'}</button>
          {state.message && !pending ? <span role={state.ok ? 'status' : 'alert'} className={state.ok ? k.ok : k.bad}>{state.message}</span> : null}</span>
      </form>
      <h2 className={k.h}>{ALWAYS_TITLE}</h2>
      <p className={k.quiet}>{ALWAYS_WORDS[audience]}</p>
      <ul className={k.list}>{fixed(rows).map((r) => <li key={r.code} className={k.row}><Words r={r} k={k} /></li>)}</ul>
    </>
  );
}
