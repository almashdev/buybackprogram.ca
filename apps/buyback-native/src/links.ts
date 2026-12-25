// A link from outside the app (an email, a text or a tapped alert) as the site path the app opens. Pure, tested with npm test.
const HOSTS = ['https://buybackprogram.ca', 'https://www.buybackprogram.ca', 'buyback://'];
const SIGN_IN = /^\/app\/account-callback(?:[/?#]|$)/;
/** The browser's return from the Almash sign-in: src/almash.ts reads it, and it is never a page. */
export const isSignInReturn = (url: string | null): boolean => !!url && HOSTS.some((h) => url.startsWith(h) && SIGN_IN.test(`/${url.slice(h.length).replace(/^\/+/, '')}`));
/** The site path of one of our addresses or of a bare "/path", or null for anyone else's address. An investor email link opens the native sign-in with the link filled in. */
export function appPath(url: string): string | null {
  const h = HOSTS.find((x) => url === x || url.startsWith(x.endsWith('/') ? x : `${x}/`));
  const p = h ? '/' + url.slice(h.length).replace(/^\/+/, '') : /^\/(?!\/)/.test(url) ? url : null;
  if (p && SIGN_IN.test(p)) return null;
  const m = p ? /^\/investor\/in\/([\w-]{43})\/?(?:[?#].*)?$/.exec(p) : null;
  return m ? `/investor/sign-in?link=${m[1]}` : p;
}
