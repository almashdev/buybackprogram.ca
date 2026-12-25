import Link from 'next/link';
import { livePages } from '@/server/staff-pages';

/** The Sales people who have a page, on the Contact page: the one place of the site that leads to them. Nothing when there are none. */
export async function SalesPeople() {
  const people = await livePages().catch(() => []);
  if (!people.length) return null;
  return (
    <section className="mt-14" aria-labelledby="sales-people">
      <h2 id="sales-people" className="font-[var(--font-clash)] text-2xl text-navy font-semibold">Write to one of us</h2>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((p) => (
          <li key={p.handle}><Link href={`/p/${p.handle}`} prefetch={false} className="flex h-full min-h-[56px] items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-amber">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-amber font-bold text-navy">{p.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0"><span className="block font-semibold text-navy">{p.name}</span>{p.headline ? <span className="block text-sm text-grey-text [overflow-wrap:anywhere]">{p.headline}</span> : null}</span>
          </Link></li>))}
      </ul>
    </section>
  );
}
