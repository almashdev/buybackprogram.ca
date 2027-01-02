import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Beacon } from '@/features/track/Beacon';
import { Lens } from '@/features/track/Lens';
import { UnsentForms } from '@/features/forms/UnsentForms';
import { PublicExtras } from '@/features/chat/PublicExtras';
import { LinkTray } from '@/features/uploads/LinkTray';
import { StaleGuard } from '@almash/kit/client-error/StaleGuard';
import { SiteOnly } from '@/features/staff-pages/SiteOnly';
import { ORIGIN } from '@/lib/site-seo';
import './globals.css';
import '@almash/kit/ui/button-motion.css';
import '@almash/kit/select/select.css';
import '@almash/kit/ui/float.css';
import '@almash/kit/chat/chat.css';
import '@almash/kit/ui/pill.css';
import '@almash/kit/by-category/by-category.css';
import { ButtonMotion } from '@almash/kit/ui/button-motion';
import { SelectSearch } from '@almash/kit/select';
import { Amounts } from '@almash/kit/forms/amounts';
import '@/portable/motion/tokens.css';
import '@almash/kit/motion/motion.css';
import '@almash/kit/loader/loader.css';
import { MotionRuntime } from '@almash/kit/motion';
import { RouteProgress } from '@/components/loader/RouteProgress';
import { DomGuard } from '@/lib/client-error/DomGuard'
import { AppShellMount } from '@/features/app-shell/AppShellMount'
import { searchVerification } from '@almash/kit/seo'

// The brand faces are served from this site (SIL Open Font License files in ./fonts): no call to a font host, at build or in the browser.
const sora = localFont({ src: './fonts/sora.woff2', variable: '--font-sora', display: 'swap', weight: '100 800' });
const plusJakarta = localFont({ src: './fonts/plus-jakarta-sans.woff2', variable: '--font-clash', display: 'swap', weight: '200 800' });

export const metadata: Metadata = { metadataBase: new URL(ORIGIN), verification: searchVerification(process.env), applicationName: 'BuyBack Program', icons: { icon: '/icon.svg', apple: '/apple-icon.png' } };
export const viewport: Viewport = { themeColor: '#0F1B2D', width: 'device-width', initialScale: 1 };

// the site's and the portal's tab bars, figures, lists and save statuses for the motion kit (@almash/kit/motion)
const MOTION_HOOKS = { tabs: '.ptabs', counters: '.pt strong, .pt b, [data-stat]', lists: '.ptable tbody, .plist', statuses: '.pok, [data-saved]' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA" className={`${sora.variable} ${plusJakarta.variable} scroll-smooth`}>
      <head><DomGuard /></head>
      <body className="font-sans antialiased">
        {/* ported from CarmaCars release 48: the amber bar and the page's skeleton the moment a link is tapped */}
        <RouteProgress />
        <ButtonMotion /><SelectSearch /><Amounts />
        <UnsentForms />
        {children}
        <SiteOnly>
          <Beacon />
          <Lens />
          <PublicExtras />
          <LinkTray />
        </SiteOnly>
        <StaleGuard />
        <AppShellMount />
        <MotionRuntime hooks={MOTION_HOOKS} />
      </body>
    </html>
  );
}
