import 'server-only';
import { crossSiteWriteRefused } from '@almash/kit/security';

/** A write from another website. The proxy refuses it first; this one stays for a route that is ever left out of it. */
export const crossSite = (req: Request): boolean => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'), []); };
