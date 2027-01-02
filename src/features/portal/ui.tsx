import { cad } from '@/lib/cad';
import { shortWhen, upFirst } from '@/lib/dates';
import Link from 'next/link';
import { listData, type ListOptions } from '@almash/kit/list';
import { ListRows, ListTools } from '@almash/kit/list/tools';
import '@almash/kit/list/list.css';

// Portal building blocks (one set for Admin and every staff role; tokens in src/app/portal.css).
export const when = (iso: string | null | undefined): string => shortWhen(iso);
export { cad };
export function Head({ title, purpose, children }: { title: string; purpose?: string; children?: React.ReactNode }) {
  return <header className="ph"><div><h1>{title}</h1>{purpose ? <p className="pm">{purpose}</p> : null}</div>{children ? <div className="ph__acts">{children}</div> : null}</header>;
}
export function Card({ title, children, warn, id }: { title: string; children: React.ReactNode; warn?: boolean; id?: string }) {
  return <section id={id} className={`pc${warn ? ' pc--warn' : ''}`}><h2>{title}</h2>{children}</section>;
}
export function Tiles({ items, title }: { title?: string; items: Array<{ k: string; v: React.ReactNode; href?: string; warn?: boolean }> }) {
  return <>{title ? <h2 className="pt__t">{title}</h2> : null}<div className="pt">{items.map((i) => i.href ? <Link key={i.k} href={i.href} className={`pt__i${i.warn ? ' is-warn' : ''}`}><span>{i.k}</span><b>{i.v}</b></Link> : <div key={i.k} className={`pt__i${i.warn ? ' is-warn' : ''}`}><span>{i.k}</span><b>{i.v}</b></div>)}</div></>;
}
export function Badge({ children, tone }: { children: React.ReactNode; tone?: 'hot' | 'warm' | 'ok' | 'bad' | 'muted' }) { return <span className={`pg pg--${tone ?? 'muted'}`}>{typeof children === 'string' ? upFirst(children) : children}</span>; }
export function Tabs({ items, current }: { items: Array<[string, string, number?]>; current: string }) {
  return <nav className="ptabs" aria-label="Views">{items.map(([href, label, n]) => <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}>{label}{n !== undefined ? <span className="ptabs__n">{n}</span> : null}</Link>)}</nav>;
}
// A list of 8 rows or more can be searched, filtered and sorted (@almash/kit/list); `list` says what the columns do not.
export function Table<T>({ rows, cols, empty = 'Nothing here yet.', caption, list, rowKey = (r) => String((r as { id?: string }).id ?? '') }: { rows: T[]; cols: Array<{ head: string; cell: (r: T) => React.ReactNode; num?: boolean }>; empty?: string; caption: string; list?: ListOptions; rowKey?: (r: T) => string }) {
  if (!rows.length) return <p className="pm pe">{empty}</p>;
  // on a phone each row is a card: the first column its title, the others "label: value" (portal.css); the roles keep it a table for a screen reader
  const drawn = rows.map((r, i) => <tr key={rowKey(r) || i} role="row">{cols.map((c) => { const v = c.cell(r); return <td key={c.head} role="cell" data-l={c.head || undefined} className={c.num ? 'num' : typeof v === 'string' && v.length <= 20 ? 'pnw' : undefined}>{v}</td>; })}</tr>);
  return <ListTools data={listData(drawn, cols.map((c) => c.head), { id: caption, ...list })}><div className="pscroll" tabIndex={0} role="region" aria-label={caption}><table className="ptable" role="table"><caption className="sr-only">{caption}</caption><thead role="rowgroup"><tr role="row">{cols.map((c) => <th key={c.head} scope="col" role="columnheader" className={c.num ? 'num' : undefined}>{c.head}</th>)}</tr></thead>
    <tbody role="rowgroup"><ListRows /></tbody></table></div></ListTools>;
}
/** The same tools over records drawn as cards or lines: each child is a plain element (<section>, <li>), so its words can be found. */
export function Records({ id, children, as: As = 'div', className, testId }: { id: string; children: React.ReactNode; as?: 'div' | 'ul'; className?: string; testId?: string }) {
  return <ListTools data={listData(children, [], { id })}><As className={className} data-testid={testId}><ListRows /></As></ListTools>;
}
export function Kv({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return <dl className="pkv">{rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
