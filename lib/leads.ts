// Form to database to email. Copied from the almash build
// (app/api/contact/route.ts: insert the contact, send the confirmation,
// log the send), plus a notice to the business inbox. Runs on the server only.
import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"
import { BRAND, type Brand } from "@/lib/brand"
import type { EmailMessage, SendResult } from "@/lib/email/send"
import { confirmationEmailHtml, notifyAdminEmailHtml } from "@/lib/email/templates"

export const LEAD_STATUSES = [
  "new", "quoted", "follow_up_1", "follow_up_2", "follow_up_3", "closed_won", "closed_lost",
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

/** What an Admin may change on a lead (the database allows these two columns only). */
export const leadUpdateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(LEAD_STATUSES),
  notes: z.string().trim().max(5000),
})

export interface LeadInput {
  form: string
  name?: string
  email: string
  phone?: string
  message?: string
  form_data: Record<string, unknown>
}

export interface ConfirmationWords {
  subject: string
  intro: string
  outro: string
  cta: string
}

export interface LeadDeps {
  db: SupabaseClient
  send: (msg: EmailMessage) => Promise<SendResult>
  brand?: Brand
}

export type LeadResult =
  | { ok: true; id: string; emailed: boolean }
  | { ok: false; status: 400 | 500; error: string }

export async function saveLead(lead: LeadInput, words: ConfirmationWords, deps: LeadDeps): Promise<LeadResult> {
  const brand = deps.brand ?? BRAND
  const { data, error } = await deps.db
    .from("leads")
    .insert({
      form: lead.form,
      name: lead.name || null,
      email: lead.email,
      phone: lead.phone || null,
      message: lead.message || null,
      form_data: lead.form_data,
      status: "new",
    })
    .select("id")
    .single()

  if (error || !data) {
    console.error("[leads] insert failed:", error?.message)
    return { ok: false, status: 500, error: "Could not save your request. Please try again." }
  }
  const id = data.id as string

  const confirmation: EmailMessage = {
    from: brand.from,
    to: lead.email,
    replyTo: brand.replyTo,
    subject: words.subject,
    html: confirmationEmailHtml({ brand, name: lead.name, inquiry: lead.message, ...words }),
  }
  const title = `New ${lead.form.replace(/_/g, " ")} request`
  const notify: EmailMessage = {
    from: brand.from,
    to: brand.notifyTo,
    replyTo: lead.email,
    subject: `${title}: ${lead.name || lead.email}`,
    html: notifyAdminEmailHtml({
      brand,
      title,
      leadId: id,
      fields: { Name: lead.name, Email: lead.email, Phone: lead.phone, Message: lead.message, ...lead.form_data },
    }),
  }

  const sent = await Promise.all([deps.send(confirmation), deps.send(notify)])
  const rows = [confirmation, notify].map((msg, i) => ({
    lead_id: id,
    email_type: i === 0 ? "confirmation" : "admin_notify",
    subject: msg.subject,
    to_email: msg.to,
    from_email: msg.from,
    provider: sent[i].provider,
    provider_id: sent[i].id ?? null,
    success: !sent[i].error,
    error: sent[i].error ?? null,
  }))
  const { error: logError } = await deps.db.from("email_log").insert(rows)
  if (logError) console.error("[leads] email_log insert failed:", logError.message)
  for (const r of rows) if (!r.success) console.error(`[leads] ${r.email_type} email failed:`, r.error)

  return { ok: true, id, emailed: !sent[0].error }
}
