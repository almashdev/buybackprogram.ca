import Link from 'next/link';
import type { NextStep, StepLink } from './next-step';

const a = 'underline font-semibold text-navy';
/** A link in the card: a part of this page, a file (opened with the sale's private link), another site, or a page. */
function Go({ l, q, className = a }: { l: StepLink; q: string; className?: string }) {
  if (l.to.startsWith('/files/')) return <a className={className} href={`${l.to}${q}`} target="_blank" rel="noopener">{l.label}</a>;
  if (l.to.startsWith('#') || l.to.endsWith('/certificate')) return <a className={className} href={l.to}>{l.label}</a>;
  return <Link className={className} href={l.to}>{l.label}</Link>;
}
// "What happens now", first on a sale and on a request: what the seller does, what we do, and by when.
export function NextCard({ n, q = '', children }: { n: NextStep; q?: string; children?: React.ReactNode }) {
  const eye = 'text-xs uppercase tracking-wider text-grey-text mb-1.5';
  return (
    <section className={`rounded-xl border-2 bg-card p-5 sm:p-6 ${n.bad ? 'border-destructive' : 'border-amber'}`} aria-labelledby="next-title" data-testid="next-card">
      <p className="text-xs uppercase tracking-wider text-amber-ink font-semibold mb-1">What happens now</p>
      <h2 id="next-title" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4 break-words">{n.title}</h2>
      <div className={`grid gap-5 ${n.we || n.by ? 'sm:grid-cols-2' : ''}`}>
        <div><h3 className={eye}>You</h3><ul className="space-y-2 text-sm text-navy">{n.you.map((t) => <li key={t.text} className="break-words">{t.text}{t.link ? <> <Go l={t.link} q={q} /></> : null}</li>)}</ul></div>
        {n.we || n.by ? <div className="space-y-4">
          {n.we ? <div><h3 className={eye}>Us</h3><p className="text-sm text-navy break-words">{n.we}</p></div> : null}
          {n.by ? <div><h3 className={eye}>By when</h3><p className="text-sm text-navy font-semibold">{n.by}</p></div> : null}</div> : null}
      </div>
      {n.track ? <p className="mt-4 rounded-lg bg-secondary px-4 py-3 text-sm text-navy break-words" data-testid="tracking">Tracking number: <b>{n.track.number}</b>{n.track.url ? <>. <a className={a} href={n.track.url} target="_blank" rel="noopener noreferrer">Track it with {n.track.carrier}</a></> : null}</p> : null}
      {n.cta ? <Link data-bm="primary" className="mt-5 inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href={n.cta.to}>{n.cta.label}</Link> : null}
      {children}
    </section>
  );
}
