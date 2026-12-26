'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Smartphone, Tag, User } from 'lucide-react';

// The app's seller tabs (apps/buyback-native/src/portals/menu.ts, 'public'), same order and words, for a signed-in seller on a
// phone. The app's Shop tab is left out: the seller side never links the buyer side (REQ-082, components/menu.ts BUYER_SIDE).
// More is the footer, which holds the pages the app lists under More.
const TABS = [['Sell', '/', Tag], ['Devices', '/devices', Smartphone], ['Account', '/account', User], ['More', '#site-footer', LayoutGrid]] as const;

export function AccountBar() {
  const here = usePathname();
  return (
    <nav className="abar" aria-label="Main tabs">
      {TABS.map(([label, href, Icon]) => <Link key={href} href={href} aria-current={href === '/account' && here.startsWith(href) ? 'page' : undefined}><Icon className="w-5 h-5" aria-hidden="true" />{label}</Link>)}
    </nav>
  );
}
