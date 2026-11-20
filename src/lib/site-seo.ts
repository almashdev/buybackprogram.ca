import type { SiteSeo } from '@almash/kit/seo';

export const ORIGIN = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://buybackprogram.ca').replace(/\/$/, '');
export const SITE: SiteSeo = { origin: ORIGIN, name: 'BuyBack Program', locale: 'en-CA', logo: '/icon.svg', defaultImage: '/og?title=Sell%20your%20phone%2C%20tablet%20or%20laptop', profiles: [] } as SiteSeo;
export const PRIVATE_PATHS = ['/staff', '/admin', '/sso', '/sign-in', '/my-request', '/sale', '/test', '/account', '/files', '/unsubscribe', '/api/', '/internal/'];
