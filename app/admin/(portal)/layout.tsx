import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { signOut } from "@/app/admin/actions"
import { getAdminUser } from "@/lib/admin"
import { BRAND } from "@/lib/brand"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: `Admin | ${BRAND.name}`, robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getAdminUser(await createClient())
  if (!user) redirect("/admin/login")

  return (
    <div className="min-h-screen bg-gray-50 text-[#0F1B2D] font-sans">
      <header className="border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/admin" className="font-semibold">{BRAND.name} Admin</Link>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-gray-500 text-sm truncate hidden sm:inline">{user.email}</span>
            <form action={signOut}>
              <button type="submit" className="text-sm text-gray-500 hover:text-[#0F1B2D] transition-colors">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
    </div>
  )
}
