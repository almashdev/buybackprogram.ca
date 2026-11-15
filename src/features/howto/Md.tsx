import { mdBlocks, type Block, type Inline } from '@/lib/md';

const Parts = ({ p }: { p: Inline[] }) => <>{p.map((x, i) => (x.bold ? <b key={i}>{x.text}</b> : <span key={i}>{x.text}</span>))}</>;
function One({ b }: { b: Block }) {
  if ('items' in b) { const L = b.kind === 'ol' ? 'ol' : 'ul'; return <L className={`${b.kind === 'ol' ? 'list-decimal' : 'list-disc'} pl-6 space-y-2`}>{b.items.map((it, j) => <li key={j}><Parts p={it} /></li>)}</L>; }
  if (b.kind === 'h2') return <h2 className="font-[var(--font-clash)] text-2xl font-semibold pt-4"><Parts p={b.parts} /></h2>;
  if (b.kind === 'h3') return <h3 className="text-lg font-semibold pt-2"><Parts p={b.parts} /></h3>;
  return <p><Parts p={b.parts} /></p>;
}
/** A guide's text as headings, paragraphs and lists, in the site's type scale. */
export function Md({ md }: { md: string }) { return <div className="space-y-4 text-navy leading-relaxed">{mdBlocks(md).map((b, i) => <One key={i} b={b} />)}</div>; }
