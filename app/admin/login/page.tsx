// Markup copied from the almash build (app/admin/login/page.tsx), with the
// email field from the cleanguys build. Sign-in is Supabase Auth.
import type { Metadata } from "next"
import { signIn } from "@/app/admin/actions"
import { SubmitButton } from "@/app/admin/submit-button"
import { BRAND } from "@/lib/brand"

export const metadata: Metadata = { title: `Admin sign in | ${BRAND.name}`, robots: { index: false, follow: false } }

const ERRORS: Record<string, string> = {
  missing: "Enter your email and password.",
  invalid: "Wrong email or password.",
  not_admin: "This account does not have Admin access.",
}

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const message = error ? ERRORS[error] : undefined
  const inputCls = "w-full bg-white border border-gray-300 rounded-lg px-4 py-2.5 text-[#0F1B2D] placeholder-gray-400 focus:outline-none focus:border-[#F59E0B] transition-colors"

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-gray-500 text-sm uppercase tracking-widest mb-2">{BRAND.name}</p>
          <h1 className="text-[#0F1B2D] text-2xl font-semibold">Admin Access</h1>
        </div>
        <form action={signIn} className="space-y-4">
          <div>
            <label className="block text-gray-500 text-sm mb-1.5" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required className={inputCls} />
          </div>
          <div>
            <label className="block text-gray-500 text-sm mb-1.5" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className={inputCls} />
          </div>
          {message && <p role="alert" className="text-red-700 text-sm">{message}</p>}
          <SubmitButton
            label="Sign in"
            pendingLabel="Signing in..."
            className="w-full bg-[#0F1B2D] text-white rounded-lg px-4 py-2.5 font-medium hover:bg-black/80 transition-colors disabled:opacity-50"
          />
        </form>
      </div>
    </div>
  )
}
