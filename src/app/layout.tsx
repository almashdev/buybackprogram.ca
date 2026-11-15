import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Beacon } from '@/features/track/Beacon';
import { PublicExtras } from '@/features/chat/PublicExtras';
import { StaleBuildListener } from '@/lib/client-error/Recover';
import { ORIGIN } from '@/lib/site-seo';
import './globals.css';
import { DomGuard } from '@/lib/client-error/DomGuard'
import { AppShellMount } from '@/features/app-shell/AppShellMount'
import { searchVerification } from '@almash/kit/seo'

// The brand faces are served from this site (SIL Open Font License files in ./fonts): no call to a font host, at build or in the browser.
const sora = localFont({ src: './fonts/sora.woff2', variable: '--font-sora', display: 'swap', weight: '100 800' });
const plusJakarta = localFont({ src: './fonts/plus-jakarta-sans.woff2', variable: '--font-clash', display: 'swap', weight: '200 800' });

export const metadata: Metadata = { metadataBase: new URL(ORIGIN), verification: searchVerification(process.env), applicationName: 'BuyBack Program', icons: { icon: '/icon.svg', apple: '/apple-icon.png' } };
export const viewport: Viewport = { themeColor: '#0F1B2D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA" className={`${sora.variable} ${plusJakarta.variable} scroll-smooth`}>
      <head><DomGuard /></head>
      <body className="font-sans antialiased">
        {children}
        <Beacon />
        <PublicExtras />
        <StaleBuildListener />
        <AppShellMount />
      </body>
    </html>
  );
}
