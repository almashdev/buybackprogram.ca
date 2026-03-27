import type { Metadata } from 'next'
import { AccountNav } from '@/components/account/account-nav'

export const metadata: Metadata = {
  title: 'My Account | BuyBackProgram',
}

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <AccountNav />
      <main className="max-w-4xl mx-auto px-4 py-8">{children}</main>
    </div>
  )
}
