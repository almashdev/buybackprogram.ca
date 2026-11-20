import { headers } from 'next/headers';

// The BuyBack mark above the home hero's heading, drawn in (ported from CarmaCars release 48 AN, LineDraw): the amber
// arrow traces its circle, then the arrowhead and the white B fill in. Once a session, decided by an inline script before
// the first paint; under reduced motion or the Pause animations control the mark shows at once. Same paths as public/icon.svg.
const KEY = 'bb-hero-draw';
const script = `try{var h=document.documentElement;if(!h.dataset.moDraw&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&h.dataset.motion!=='reduced'&&!sessionStorage.getItem('${KEY}')){h.dataset.moDraw='play';sessionStorage.setItem('${KEY}','1')}}catch(e){}`;
const ARC = 'M90 30a60 60 0 1 1-56.4 39.5';
const HEAD = 'M17 58l20-4 7 21z';
const B = 'M70 58h25c13 0 21 6.5 21 16.5 0 6.5-3.5 11-9 13 7 1.8 11.5 7 11.5 14.5 0 11-8.5 18-22.5 18H70zm14 12v13h9c5 0 8-2.4 8-6.5S98 70 93 70zm0 24v14h10.5c5.5 0 8.5-2.6 8.5-7s-3-7-8.5-7z';

export async function HeroMark() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: script }} />
      <svg className="mo-draw bb-mark" viewBox="0 0 180 180" width={64} height={64} role="img" aria-label="BuyBack Program" data-testid="hero-mark"
        style={{ ['--mo-draw-ms' as string]: '1300ms', ['--mo-draw-width' as string]: '3' }}>
        <path className="bb-mark__arc" d={ARC} fill="none" stroke="#F59E0B" strokeWidth={15} strokeLinecap="round" pathLength={1} />
        <path className="mo-draw__fill" d={HEAD} fill="#F59E0B" stroke="#F59E0B" strokeWidth={6} strokeLinejoin="round" />
        <path className="mo-draw__fill" d={B} fill="#FFFFFF" />
        <path className="mo-draw__stroke" d={B} stroke="#FFFFFF" pathLength={1} />
      </svg>
    </>
  );
}
