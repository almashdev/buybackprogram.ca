import type { Item } from '@almash/kit/search';

// What the on-site search offers a visitor: the public pages and every model we buy. Pure (items.test.ts).
export const GROUPS: Record<string, string> = { pages: 'Pages', models: 'Prices', help: 'Help' };

const PAGES: Item[] = [
  { t: 'Home and instant quote', s: 'Pick a model, storage and condition', h: '/', g: 'pages', w: 'sell estimate value worth' },
  { t: 'Devices we buy', s: 'Every model, with its current price', h: '/devices', g: 'pages', w: 'iphone ipad macbook samsung pixel android' },
  ...([['iPhone', 'iphone'], ['iPad', 'ipad'], ['MacBook', 'macbook'], ['Samsung Galaxy', 'samsung-galaxy'], ['Google Pixel', 'google-pixel'], ['Android phone', 'other-android']] as const).map(([n, id]): Item => ({ t: `Sell your ${n}`, s: 'Every model, its price today and how to sell it', h: `/sell-${id}`, g: 'pages' })),
  { t: 'Sell a broken or cracked device', s: 'It still has a price', h: '/sell-broken', g: 'pages', w: 'damaged cracked faulty for parts' },
  { t: 'Business and bulk sales', s: 'One quote, collection and payment for many devices', h: '/business', g: 'pages', w: 'fleet company bulk' },
  { t: 'Shop used devices', s: 'Inspected, wiped and IMEI checked', h: '/shop', g: 'pages', w: 'buy refurbished cheapest pick kind' },
  { t: 'Compare', s: 'Selling to us next to a trade-in or a private sale', h: '/compare', g: 'pages', w: 'trade in private sale where to sell my phone' },
  { t: 'How it works', s: 'From a quote to payment', h: '/how-it-works', g: 'help', w: 'steps process inspection payout' },
  { t: 'Guides', s: 'Get your device ready to sell', h: '/guides', g: 'help', w: 'wipe reset icloud factory' },
  { t: 'Questions and answers', s: 'Quotes, inspection, payment', h: '/faq', g: 'help', w: 'faq support' },
  { t: 'Contact', s: 'Write, call or WhatsApp', h: '/contact', g: 'help', w: 'phone email whatsapp' },
  { t: 'About', s: 'Who buys your device', h: '/about', g: 'pages' },
  { t: 'Blog', s: 'Guides on selling used devices', h: '/blog', g: 'pages' },
  { t: 'Careers', s: 'Open roles', h: '/careers', g: 'pages', w: 'jobs hiring' },
  { t: 'Privacy policy', s: 'What we collect and why', h: '/privacy', g: 'pages' },
  { t: 'Cancel a sale or decline an offer', s: 'Saying no at every step, and a free return', h: '/cancellation', g: 'pages' },
  { t: 'Terms of use', s: 'How quotes and offers work', h: '/terms', g: 'pages' }
];

/** The model typed in full comes first, before its Pro and Max; the rest keep the order they came in. */
export function exactFirst<T extends { title: string }>(rows: T[], typed: string): T[] {
  const exact = `my ${typed.trim().toLowerCase()} worth`;
  return [...rows].sort((a, b) => Number(b.title.toLowerCase().includes(exact)) - Number(a.title.toLowerCase().includes(exact)));
}
export function searchItems(models: Array<{ slug: string; name: string }>): Item[] {
  // shortest name first: "iphone 13" offers the iPhone 13 before its Pro and Max
  return [...PAGES, ...[...models].sort((a, b) => a.name.length - b.name.length).map((m): Item => ({ t: `What is my ${m.name} worth?`, s: 'Current prices by storage and condition', h: `/worth/${m.slug}`, g: 'models', w: m.name }))];
}
