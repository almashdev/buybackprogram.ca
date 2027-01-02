import type { SiteSeo } from '@almash/kit/seo';

// read by name, so the value the server starts with is used, not one fixed when the image was built (go-live rule)
const APP_URL_NAME = 'NEXT_PUBLIC_APP_URL';
export const ORIGIN = (process.env[APP_URL_NAME] || 'https://buybackprogram.ca').replace(/\/$/, '');
export const SITE: SiteSeo = { origin: ORIGIN, name: 'BuyBack Program', locale: 'en-CA', logo: '/icon.svg', defaultImage: '/og?title=Sell%20your%20phone%2C%20tablet%20or%20laptop', profiles: [] } as SiteSeo;
export const PRIVATE_PATHS = ['/staff', '/admin', '/investor', '/sso', '/sign-in', '/my-request', '/call/', '/sale', '/invoice/', '/sign/', '/certificate', '/test', '/account', '/files', '/unsubscribe', '/email-choices/', '/api/', '/internal/'];
