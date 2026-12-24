import { shortWhen } from '@/lib/dates';
import Link from 'next/link';

// Portal building blocks (one set for Admin and every staff role; tokens in src/app/portal.css).
export const when = (iso: string | null | undefined): string => shortWhen(iso);
export const cad = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `$${Math.round(cents / 100).toLocaleString('en-CA')}`);
export function Head({ title, purpose, children }: { title: string; purpose?: string; children?: React.ReactNode }) {
  return <header className="ph"><div><h1>{title}</h1>{purpose ? <p className="pm">{purpose}</p> : null}</div>{children ? <div className="ph__acts">{children}</div> : null}</header>;
}
export function Card({ title, children, warn }: { title: string; children: React.ReactNode; warn?: boolean }) {
  return <section className={`pc${warn ? ' pc--warn' : ''}`}><h2>{title}</h2>{children}</section>;
}
export function Tiles({ items }: { items: Array<{ k: string; v: React.ReactNode; href?: string; warn?: boolean }> }) {
  return <div className="pt">{items.map((i) => i.href ? <Link key={i.k} href={i.href} className={`pt__i${i.warn ? ' is-warn' : ''}`}><span>{i.k}</span><b>{i.v}</b></Link> : <div key={i.k} className={`pt__i${i.warn ? ' is-warn' : ''}`}><span>{i.k}</span><b>{i.v}</b></div>)}</div>;
}
export function Badge({ children, tone }: { children: React.ReactNode; tone?: 'hot' | 'warm' | 'ok' | 'bad' | 'muted' }) { return <span className={`pg pg--${tone ?? 'muted'}`}>{children}</span>; }
export function Tabs({ items, current }: { items: Array<[string, string, number?]>; current: string }) {
  return <nav className="ptabs" aria-label="Views">{items.map(([href, label, n]) => <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}>{label}{n !== undefined ? <span className="ptabs__n">{n}</span> : null}</Link>)}</nav>;
}
export function Table<T>({ rows, cols, empty = 'Nothing here yet.', caption }: { rows: T[]; cols: Array<{ head: string; cell: (r: T) => React.ReactNode; num?: boolean }>; empty?: string; caption: string }) {
  if (!rows.length) return <p className="pm pe">{empty}</p>;
  // on a phone each row is a card: the first column its title, the others "label: value" (portal.css); the roles keep it a table for a screen reader
  return <div className="pscroll" tabIndex={0} role="region" aria-label={caption}><table className="ptable" role="table"><caption className="sr-only">{caption}</caption><thead role="rowgroup"><tr role="row">{cols.map((c) => <th key={c.head} scope="col" role="columnheader" className={c.num ? 'num' : undefined}>{c.head}</th>)}</tr></thead>
    <tbody role="rowgroup">{rows.map((r, i) => <tr key={i} role="row">{cols.map((c) => <td key={c.head} role="cell" data-l={c.head || undefined} className={c.num ? 'num' : undefined}>{c.cell(r)}</td>)}</tr>)}</tbody></table></div>;
}
export function Kv({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return <dl className="pkv">{rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
