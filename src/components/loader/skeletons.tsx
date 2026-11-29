import { BrandLoader, Shimmer } from './BrandLoader';

// Ported from CarmaCars release 48 (speed): the shapes a page has while it loads, built from the one loader
// (BrandLoader.tsx). The loading.tsx files of the portals render one of these, and RouteProgress shows the same shape the
// moment a link is tapped (before the server answers), so a tap never leaves the old page or a blank screen in place.
// Each shape follows its pages' layout closely enough that nothing jumps when the real page arrives.

export type Shape = 'dashboard' | 'table' | 'calendar' | 'detail' | 'form' | 'hero' | 'cards' | 'home' | 'models' | 'model' | 'page';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path segment that names one record (a booking number, an id, a plate) rather than a page. */
const isRecord = (s: string) => UUID.test(s) || /^BB-[A-Z0-9]{3,}$/i.test(s) || /^\d+$/.test(s);
const PORTALS = ['admin', 'staff', 'account'];

/** The skeleton for a page by its address (paths only; the search part never changes the shape). */
export function shapeFor(pathname: string): Shape {
  const parts = pathname.split('?')[0]!.split('#')[0]!.split('/').filter(Boolean);
  const [top, ...rest] = parts;
  if (!top) return 'home';
  if (!PORTALS.includes(top)) {
    // the device pages: /devices is the list, /worth/<model> and /sell/<model> are one model
    if (top === 'devices' || top === 'shop') return rest.length ? 'model' : 'models';
    if (top === 'worth' || top === 'sell') return rest.length ? 'model' : 'page';
    return 'page';
  }
  const last = rest[rest.length - 1] ?? '';
  if (/calendar|schedule|model/.test(last)) return 'calendar';
  if (last === 'new' || last === 'edit' || /^(apply|sign|profile|settings|account)$/.test(last)) return 'form';
  if (rest.some(isRecord)) return 'detail';
  if (top === 'account') return rest.length ? 'cards' : 'hero';
  if (!rest.length || (top === 'staff' && /^(dashboard|scorecard)$/.test(rest[0] ?? ''))) return 'dashboard';
  return 'table';
}

function Head({ wide = false }: { wide?: boolean }) {
  return (
    <div className="skp__head">
      <BrandLoader size="sm" />
      <div className="skp__title"><Shimmer w={wide ? '46%' : '32%'} h="1.9rem" /><Shimmer w="58%" h="0.9rem" /></div>
    </div>
  );
}
const Lines = ({ n, w = ['92%', '78%', '64%'] }: { n: number; w?: string[] }) => <>{Array.from({ length: n }, (_, i) => <Shimmer key={i} w={w[i % w.length]} h="0.85rem" />)}</>;
const Card = ({ h = '9rem', children }: { h?: string; children?: React.ReactNode }) => <div className="skp__card" style={{ minHeight: h }}>{children ?? <Lines n={4} />}</div>;

/** The page-shaped skeleton. `testId` lets a test tell the shapes apart. */
export function PageSkeleton({ shape }: { shape: Shape }) {
  return (
    <div className={`skp skp--${shape}`} aria-busy="true" data-testid={`skeleton-${shape}`} data-skeleton={shape}>
      {body(shape)}
    </div>
  );
}

function body(shape: Shape) {
  switch (shape) {
    case 'dashboard':
      return <><Head /><div className="skp__tiles">{[0, 1, 2, 3].map((i) => <Card key={i} h="5.5rem"><Shimmer w="40%" h="1.6rem" /><Shimmer w="70%" h="0.8rem" /></Card>)}</div>
        <div className="skp__split"><Card h="22rem"><Lines n={9} /></Card><Card h="16rem"><Lines n={6} /></Card></div></>;
    case 'table':
      return <><Head /><div className="skp__bar"><Shimmer w="16rem" h="2.5rem" /><Shimmer w="6rem" h="2.5rem" r="999px" /><Shimmer w="6rem" h="2.5rem" r="999px" /><Shimmer w="6rem" h="2.5rem" r="999px" /></div>
        <div className="skp__card skp__rows">{Array.from({ length: 9 }, (_, i) => <div key={i} className="skp__row"><Shimmer w="18%" h="0.9rem" /><Shimmer w="30%" h="0.9rem" /><Shimmer w="16%" h="0.9rem" /><Shimmer w="12%" h="0.9rem" /></div>)}</div></>;
    case 'calendar':
      return <><Head /><div className="skp__bar"><Shimmer w="10rem" h="2.5rem" /><Shimmer w="7rem" h="2.5rem" /><Shimmer w="7rem" h="2.5rem" /></div>
        <div className="skp__card skp__cal">{Array.from({ length: 10 }, (_, i) => <div key={i} className="skp__calrow"><Shimmer w="100%" h="1.1rem" /><Shimmer w={`${30 + ((i * 23) % 50)}%`} h="1.1rem" r="4px" className="skp__calbar" /></div>)}</div></>;
    case 'detail':
      return <><Head wide /><div className="skp__split"><div className="skp__stack"><Card h="12rem" /><Card h="10rem" /><Card h="8rem" /></div><div className="skp__stack"><Card h="14rem" /><Card h="7rem" /></div></div></>;
    case 'form':
      return <><Head /><div className="skp__card skp__form">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skp__field"><Shimmer w="30%" h="0.8rem" /><Shimmer w="100%" h="2.75rem" /></div>)}<Shimmer w="9rem" h="2.75rem" r="999px" /></div></>;
    case 'hero':
      return <><Head /><Shimmer w="100%" h="12rem" r="16px" /><div className="skp__tiles">{[0, 1, 2, 3].map((i) => <Card key={i} h="5rem"><Shimmer w="45%" h="1.4rem" /></Card>)}</div><Card h="10rem" /></>;
    case 'cards':
      return <><Head /><div className="skp__stack"><Card h="8rem" /><Card h="8rem" /><Card h="8rem" /></div></>;
    case 'home':
      return <><Shimmer w="100%" h="min(62vh, 34rem)" r="0" /><div className="skp__wrap"><div className="skp__grid">{[0, 1, 2].map((i) => <div key={i} className="skp__stack"><Shimmer w="100%" h="11rem" r="8px" /><Lines n={2} /></div>)}</div></div></>;
    case 'models':
      return <div className="skp__wrap"><Head /><div className="skp__bar"><Shimmer w="14rem" h="2.75rem" /><Shimmer w="8rem" h="2.75rem" /></div>
        <div className="skp__grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skp__stack"><Shimmer w="100%" h="12rem" r="8px" /><Shimmer w="70%" h="1.1rem" /><Shimmer w="40%" h="0.9rem" /></div>)}</div></div>;
    case 'model':
      return <div className="skp__wrap"><div className="skp__split skp__split--model"><div className="skp__stack"><Shimmer w="100%" h="min(52vh, 28rem)" r="8px" /><div className="skp__thumbs">{[0, 1, 2, 3].map((i) => <Shimmer key={i} w="100%" h="4.5rem" r="6px" />)}</div><Lines n={5} /></div>
        <div className="skp__card skp__stack"><BrandLoader size="sm" /><Shimmer w="60%" h="1.8rem" /><Shimmer w="40%" h="1.2rem" /><Shimmer w="100%" h="2.75rem" /><Shimmer w="100%" h="2.75rem" /><Shimmer w="100%" h="3rem" r="999px" /></div></div></div>;
    default:
      return <div className="skp__wrap"><Head wide /><Shimmer w="100%" h="14rem" r="8px" /><div className="skp__stack"><Lines n={6} /></div></div>;
  }
}
