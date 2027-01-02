// REQ-083: the public menu, built by the kit's SiteMenu. Seller side only: never link the buyer side (REQ-082).
import type { MenuItem } from '@almash/kit/site-menu';

export const MENU: MenuItem[] = [
  { label: 'Sell your device', href: '/devices', allLabel: 'Devices we buy', hint: 'What we buy and what it is worth', children: [
    { label: 'Devices we buy', href: '/devices' }, { label: 'Get a quote', href: '/#estimator' },
    { label: 'Sell your iPhone', href: '/sell-iphone' }, { label: 'Sell your iPad', href: '/sell-ipad' }, { label: 'Sell your MacBook', href: '/sell-macbook' },
    { label: 'Sell your Samsung', href: '/sell-samsung-galaxy' }, { label: 'Sell your Pixel', href: '/sell-google-pixel' }, { label: 'Sell another Android', href: '/sell-other-android' },
    { label: 'Broken or cracked', href: '/sell-broken' }, { label: 'Sell or trade in?', href: '/compare' },
  ] },
  { label: 'Business sales', href: '/business', hint: 'Sell devices in bulk' },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Resources', href: '/guides', allLabel: 'All guides', children: [
    { label: 'Guides', href: '/guides' }, { label: 'Blog', href: '/blog' }, { label: 'FAQ', href: '/faq' }, { label: 'Events', href: '/events' }, { label: 'Search', href: '/search' },
  ] },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
  { label: 'Your account', href: '/account' },
];

/** The buyer side lives on its own pages and is never linked from the seller menu. */
export const BUYER_SIDE = [/^\/shop/, /^\/buy/];
