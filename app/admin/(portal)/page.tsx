// Table copied from the almash build (app/admin/contacts/page.tsx), as a
// server component reading through the Admin's own session (RLS applies).
import Link from "next/link"
import { LEAD_STATUSES, type LeadStatus } from "@/lib/leads"
import { createClient } from "@/lib/supabase/server"
import { STATUS_COLORS, statusLabel } from "@/app/admin/status"

const PAGE_SIZE = 50

export default async function AdminLeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams
  const status = LEAD_STATUSES.includes(sp.status as LeadStatus) ? (sp.status as LeadStatus) : undefined
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1)
  const offset = (page - 1) * PAGE_SIZE

  const db = await createClient()
  let query = db
    .from("leads")
    .select("id, created_at, form, name, email, phone, status", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1)
  if (status) query = query.eq("status", status)
  const { data: leads, count, error } = await query
  const total = count ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const href = (p: number) => `/admin?${new URLSearchParams({ ...(status ? { status } : {}), page: String(p) })}`

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#0F1B2D]">Leads</h1>
        <p className="text-gray-500 text-sm">{total.toLocaleString()} total</p>
      </div>

      <nav aria-label="Filter by status" className="bg-white border border-gray-200 rounded-xl p-3 flex flex-wrap gap-2">
        <FilterLink href="/admin" active={!status}>All</FilterLink>
        {LEAD_STATUSES.map((s) => (
          <FilterLink key={s} href={`/admin?status=${s}`} active={status === s}>{statusLabel(s)}</FilterLink>
        ))}
      </nav>

      {error && <p role="alert" className="text-red-700 text-sm">Could not load leads: {error.message}</p>}

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Phone</Th>
                <Th>Form</Th>
                <Th>Status</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {(leads ?? []).length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 py-8">No leads found</td></tr>
              )}
              {(leads ?? []).map((l) => (
                <tr key={l.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <Link href={`/admin/leads/${l.id}`} className="text-[#0F1B2D] hover:text-black underline-offset-2 hover:underline">
                      {l.name ?? <span className="text-gray-400 italic">No name</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-700 break-all">{l.email}</td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{l.phone ?? "-"}</td>
                  <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{l.form.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS_COLORS[l.status as LeadStatus]}`}>{statusLabel(l.status)}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{new Date(l.created_at).toLocaleDateString("en-CA")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 text-sm">
            {page > 1 ? <Link href={href(page - 1)} className="text-gray-500 hover:text-[#0F1B2D]">Previous</Link> : <span />}
            <span className="text-xs text-gray-400">Page {page} of {totalPages}</span>
            {page < totalPages ? <Link href={href(page + 1)} className="text-gray-500 hover:text-[#0F1B2D]">Next</Link> : <span />}
          </div>
        )}
      </div>
    </div>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">{children}</th>
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${active ? "bg-[#0F1B2D] text-white border-[#0F1B2D]" : "border-gray-300 text-gray-700 hover:text-[#0F1B2D]"}`}
    >
      {children}
    </Link>
  )
}
