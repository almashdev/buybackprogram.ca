import 'server-only';
import { publicRead, rpc } from './db';
import { catalogueRead } from './site';
import { typePaths } from '@/features/seo/type-hub';

// The fixed public pages and the programmatic pages of /sitemap.xml from the database. One list feeds the
// sitemap, llms.txt and the page-list tests.
export const FIXED_PAGES: Array<{ path: string; name: string; note: string }> = [
  { path: '/', name: 'Home and instant quote', note: 'The estimator: pick a model, storage and condition and see the current quote.' },
  { path: '/devices', name: 'Devices we buy', note: 'Every model we buy, with a link to its current offer, and how we grade condition.' },
  { path: '/sell-broken', name: 'Sell a broken device', note: 'What counts as broken or cracked, what we cannot buy and the price page of every model.' },
  { path: '/in', name: 'Places', note: 'Where we buy, by province.' },
  { path: '/shop', name: 'Shop used devices', note: 'Inspected, wiped and IMEI checked devices for sale, with photos and a price.' },
  { path: '/business', name: 'Business and bulk sales', note: 'One quote, collection and payment for a company selling many devices.' },
  { path: '/compare', name: 'Compare', note: 'Selling each model to us next to a trade-in or a private sale, with our own prices.' },
  { path: '/search', name: 'Search', note: 'Find the price page for your model, a guide or a page of the site.' },
  { path: '/how-it-works', name: 'How it works', note: 'The four steps from a quote to payment, and what happens after your device arrives.' },
  { path: '/fr/comment-ca-marche', name: 'Comment ça marche', note: 'Les étapes pour vendre un appareil usagé, en français.' },
  { path: '/fr/faq', name: 'Questions et réponses', note: 'Offres, inspection, paiement et ce que nous achetons, en français.' },
  { path: '/about', name: 'About', note: 'Who buys your device, how we inspect and wipe it, and how we pay.' },
  { path: '/faq', name: 'Questions and answers', note: 'Quotes, offers, inspection, payment and what we buy.' },
  { path: '/contact', name: 'Contact', note: 'Send the team a message, call or WhatsApp.' },
  { path: '/blog', name: 'Blog', note: 'Guides on selling used devices.' },
  { path: '/careers', name: 'Careers', note: 'Open roles.' },
  { path: '/events', name: 'Events', note: 'Trade-in days where a person checks, wipes and buys your devices.' },
  { path: '/fr', name: 'En français', note: 'Vendre un téléphone, une tablette ou un portable usagé, en français.' },
  { path: '/privacy', name: 'Privacy policy', note: 'What we collect and why.' },
  { path: '/terms', name: 'Terms of use', note: 'How quotes and offers work.' },
  { path: '/cancellation', name: 'Cancel a sale', note: 'How to decline an offer and get a device back at no cost.' }
];
type Gated = Array<{ path: string; lastmod: string | null }>;
/** The pages of the price table, the comparisons, guides and businesses; a failed read with no last good copy throws (the sitemap answers 503 naming the read, REQ-148). The device type
 *  pages (/sell-iphone) join here with the date of the newest price page. */
export const gatedPagesRead = async (): Promise<Gated> => {
  const [rows, cat] = await Promise.all([publicRead('seo_sitemap', () => rpc<Gated>('seo_sitemap')), catalogueRead()]);
  const newest = rows.reduce<string | null>((d, r) => (r.lastmod && (!d || r.lastmod > d) ? r.lastmod : d), null);
  return [...typePaths(cat).map((path) => ({ path, lastmod: newest })), ...rows];
};
export const gatedPages = (): Promise<Gated> => gatedPagesRead().catch(() => []);
