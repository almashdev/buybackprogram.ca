'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { currentOf, type Group, type Item } from './menu';

const N = ({ n }: { n?: number }) => (n ? <span className="pnav__n">{n}</span> : null);
/** The menu's rows and folded groups. The group of the page you are on is open; the others open with one press. */
export function NavGroups({ top, groups, counts }: { top: Item[]; groups: Group[]; counts: Record<string, number> }) {
  const path = usePathname(), at = currentOf(path), of = (i: Item) => (i.n ? counts[i.n] ?? 0 : 0);
  const row = (i: Item) => <Link key={i.href} href={i.href} aria-current={i.href === at ? 'page' : undefined}>{i.label}<N n={of(i)} /></Link>;
  return (
    <>
      {top.map(row)}
      {groups.map((g) => (
        // a new key when the page moves to another group, so that group opens by itself
        <details key={`${g.title}${g.items.some((i) => i.href === at)}`} className="pnav__g" open={g.items.some((i) => i.href === at)}>
          <summary>{g.title}<N n={g.items.reduce((s, i) => s + of(i), 0)} /></summary>
          {g.items.map(row)}
        </details>))}
    </>
  );
}
