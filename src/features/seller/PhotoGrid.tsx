/** Photos of a sale as small pictures; each opens full size in a new tab. */
export function PhotoGrid({ ids, q, name, className = '', small }: { ids: string[]; q: string; name: string; className?: string; small?: boolean }) {
  if (!ids.length) return null;
  return (
    <ul className={`grid gap-2 ${small ? 'grid-cols-[repeat(auto-fill,minmax(4rem,1fr))]' : 'grid-cols-3 sm:grid-cols-5'} ${className}`} data-testid="photo-grid">
      {ids.map((id, i) => <li key={id}><a href={`/files/${id}${q}`} target="_blank" rel="noopener" className="block rounded-lg border border-border overflow-hidden bg-secondary hover:border-amber focus-visible:outline-2 focus-visible:outline-amber">
        {/* a private file behind the sale's own link: next/image cannot read it */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/files/${id}${q}`} alt={`${name} ${i + 1} of ${ids.length}, opens full size`} loading="lazy" decoding="async" className="aspect-square w-full object-cover text-xs text-grey-text" /></a></li>)}
    </ul>
  );
}
