import type { Metadata } from 'next'
import Link from 'next/link'
import { AdminNav } from '@/components/admin/admin-nav'

export const metadata: Metadata = {
  title: 'BuyBackProgram Admin',
  robots: 'noindex',
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 flex">
      <AdminNav />
      <main className="flex-1 p-8 overflow-auto">{children}</main>
    </div>
  )
}
