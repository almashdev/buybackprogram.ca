import type { Shape } from '@almash/kit/loader/skeletons';

// BuyBack's route map for the kit's page skeletons (REQ-078): which shape each address gets while it loads. The
// skeletons, the loader and the progress bar are the kit's (@almash/kit/loader).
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
