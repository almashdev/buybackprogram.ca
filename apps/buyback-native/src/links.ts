// A link from outside the app (an email, a text or a tapped alert) as the site path the app opens. Pure, tested with npm test.
const HOSTS = ['https://buybackprogram.ca', 'https://www.buybackprogram.ca', 'buyback://'];
/** The site path of one of our addresses or of a bare "/path", or null for anyone else's address. An investor email link opens the native sign-in with the link filled in. */
export function appPath(url: string): string | null {
  const h = HOSTS.find((x) => url === x || url.startsWith(x.endsWith('/') ? x : `${x}/`));
  const p = h ? '/' + url.slice(h.length).replace(/^\/+/, '') : /^\/(?!\/)/.test(url) ? url : null;
  const m = p ? /^\/investor\/in\/([\w-]{43})\/?(?:[?#].*)?$/.exec(p) : null;
  return m ? `/investor/sign-in?link=${m[1]}` : p;
}
