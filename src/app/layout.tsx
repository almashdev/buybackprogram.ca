import type { Metadata, Viewport } from 'next';
import { Sora, Plus_Jakarta_Sans } from 'next/font/google';
import { Beacon } from '@/features/track/Beacon';
import { ORIGIN } from '@/lib/site-seo';
import './globals.css';

const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap' });
const plusJakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-clash', weight: ['500', '600', '700', '800'], display: 'swap' });

export const metadata: Metadata = { metadataBase: new URL(ORIGIN), applicationName: 'BuyBack Program', icons: { icon: '/icon.svg', apple: '/apple-icon.png' } };
export const viewport: Viewport = { themeColor: '#0F1B2D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA" className={`${sora.variable} ${plusJakarta.variable} scroll-smooth`}>
      <body className="font-sans antialiased">
        {children}
        <Beacon />
      </body>
    </html>
  );
}
