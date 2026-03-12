import type { Metadata, Viewport } from 'next'
import { Sora, Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const sora = Sora({ 
  subsets: ["latin"],
  variable: '--font-sora',
  display: 'swap',
})

// Using Plus Jakarta Sans as display font (similar aesthetic to Clash Display)
const plusJakarta = Plus_Jakarta_Sans({ 
  subsets: ["latin"],
  variable: '--font-clash',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'BuyBackProgram | Sell Your Phone, Get Paid Today | Toronto & GTA',
  description: 'Fast, fair offers on used iPhones, Androids, iPads, and MacBooks. Drop off locally or ship. Cash in hand same day — no listings, no waiting. Toronto\'s trusted device buyback service.',
  keywords: 'sell phone Toronto, sell iPhone Toronto, sell MacBook Toronto, phone buyback, device trade-in, sell used phone, sell Samsung Toronto, sell iPad Toronto',
  openGraph: {
    title: 'BuyBackProgram | Sell Your Phone, Get Paid Today',
    description: 'Fast, fair offers on used devices. Same-day payment in Toronto & GTA.',
    url: 'https://buybackprogram.ca',
    siteName: 'BuyBackProgram',
    locale: 'en_CA',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#0F1B2D',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${sora.variable} ${plusJakarta.variable} scroll-smooth`}>
      <body className="font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
