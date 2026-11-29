// Copied from the almash build (app/admin/contacts/[id]/page.tsx): details,
// form data, edit form and email history, as a server component.
import Link from "next/link"
import { notFound } from "next/navigation"
import { updateLead } from "@/app/admin/actions"
import { STATUS_COLORS, statusLabel } from "@/app/admin/status"
import { SubmitButton } from "@/app/admin/submit-button"
import { LEAD_STATUSES, type LeadStatus } from "@/lib/leads"
import { createClient } from "@/lib/supabase/server"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const inputCls = "w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-[#0F1B2D] focus:outline-none focus:border-[#F59E0B] transition-colors"

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const { id } = await params
  const { saved, error } = await searchParams
  if (!UUID.test(id)) notFound()

  const db = await createClient()
  const [leadRes, emailsRes] = await Promise.all([
    db.from("leads").select("*").eq("id", id).maybeSingle(),
    db.from("email_log").select("id, sent_at, email_type, subject, to_email, provider, success, error").eq("lead_id", id).order("sent_at", { ascending: false }),
  ])
  const lead = leadRes.data
  if (!lead) notFound()
  const emails = emailsRes.data ?? []
  const formData = (lead.form_data ?? {}) as Record<string, unknown>

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/admin" className="text-sm text-gray-500 hover:text-[#0F1B2D] transition-colors">Back to Leads</Link>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-[#0F1B2D] break-words">{lead.name ?? lead.email}</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {String(lead.form).replace(/_/g, " ")} · Added {new Date(lead.created_at).toLocaleString("en-CA")}
          </p>
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full whitespace-nowrap ${STATUS_COLORS[lead.status as LeadStatus]}`}>{statusLabel(lead.status)}</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-medium text-gray-700">Contact</h2>
        <Row label="Email"><a href={`mailto:${lead.email}`} className="hover:underline">{lead.email}</a></Row>
        {lead.phone && <Row label="Phone"><a href={`tel:${lead.phone}`} className="hover:underline">{lead.phone}</a></Row>}
        {lead.message && <Row label="Message"><span className="whitespace-pre-line">{lead.message}</span></Row>}
        {Object.entries(formData).filter(([, v]) => v !== "" && v !== null).map(([k, v]) => (
          <Row key={k} label={k.replace(/_/g, " ")}>{String(v)}</Row>
        ))}
      </div>

      <form action={updateLead} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-medium text-gray-700">Work this lead</h2>
        <input type="hidden" name="id" value={lead.id} />
        <div>
          <label htmlFor="status" className="block text-xs text-gray-500 mb-1">Status</label>
          <select id="status" name="status" defaultValue={lead.status} className={inputCls}>
            {LEAD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="notes" className="block text-xs text-gray-500 mb-1">Notes</label>
          <textarea id="notes" name="notes" rows={4} maxLength={5000} defaultValue={lead.notes ?? ""} className={inputCls} placeholder="Internal notes" />
        </div>
        <div className="flex items-center gap-3">
          <SubmitButton
            label="Save changes"
            pendingLabel="Saving..."
            className="bg-[#0F1B2D] text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-black/80 disabled:opacity-50 transition-colors"
          />
          {saved && <span role="status" className="text-green-700 text-sm">Saved</span>}
          {error && <span role="alert" className="text-red-700 text-sm">Could not save. Try again.</span>}
        </div>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-sm font-medium text-gray-700 mb-4">Email history ({emails.length})</h2>
        {emails.length === 0 ? (
          <p className="text-gray-400 text-sm">No emails sent yet.</p>
        ) : (
          <div className="space-y-2">
            {emails.map((e) => (
              <div key={e.id} className="flex items-start gap-3 py-2.5 border-b border-gray-200 last:border-0">
                <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${e.success ? "bg-green-500" : "bg-red-500"}`} aria-label={e.success ? "sent" : "failed"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs bg-white px-2 py-0.5 rounded text-gray-700">{String(e.email_type).replace(/_/g, " ")}</span>
                    <span className="text-sm text-gray-800 break-words">{e.subject}</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 break-all">
                    {new Date(e.sent_at).toLocaleString("en-CA")} · to {e.to_email} · {e.provider}
                  </p>
                  {e.error && <p className="text-xs text-red-700 mt-0.5 break-words">{e.error}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row gap-1 sm:gap-3">
      <span className="text-xs text-gray-400 sm:w-36 shrink-0 pt-0.5 capitalize">{label}</span>
      <span className="text-sm text-gray-800 break-words min-w-0">{children}</span>
    </div>
  )
}
