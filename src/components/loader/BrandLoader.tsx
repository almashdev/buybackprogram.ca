// Ported from CarmaCars release 48 (speed). THE loader of the whole site, in this one file. Every loading state uses
// it: the loading.tsx skeletons, the skeleton shown while a page is on its way (RouteProgress), the top progress bar and a
// button whose form is being sent. To change how loading looks (the owner's reel), change this file only: the mark, its
// motion, the shimmer, the bar and the busy button are all here; the skeleton shapes (skeletons.tsx) only place it.
// No 'use client' and no hooks: it renders on the server and in client components alike. Its styles are loader.css, which the root
// layout imports on every page, so a busy button looks right on any page. Under
// prefers-reduced-motion nothing moves: the mark and the shimmer hold still and the bar fills without sliding.

type Size = 'sm' | 'md' | 'lg';
const PX: Record<Size, number> = { sm: 18, md: 32, lg: 56 };

/** The BuyBack mark, pulsing gently, with a word for screen readers. `inline` sits in a line of text or a button. */
export function BrandLoader({ size = 'md', label = 'Loading', inline = false, className = '' }: { size?: Size; label?: string; inline?: boolean; className?: string }) {
  const px = PX[size];
  return (
    <span className={`bl bl--${size}${inline ? ' bl--inline' : ''} ${className}`.trim()} role="status" data-testid="brand-loader">
      <span className="bl__mark" aria-hidden="true" style={{ width: px, height: px }}>
        {/* the brand kit's square mark (public/icon.svg); cached by every page that shows the favicon */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" width={px} height={px} alt="" decoding="async" />
      </span>
      <span className="vh">{label}</span>
    </span>
  );
}

/** One shimmering placeholder block (a line of text, a photo, a card). Sizes in CSS lengths. */
export function Shimmer({ w = '100%', h = '1em', r, className = '' }: { w?: string; h?: string; r?: string; className?: string }) {
  return <span className={`bl-sh ${className}`.trim()} aria-hidden="true" style={{ width: w, height: h, ...(r ? { borderRadius: r } : {}) }} />;
}
