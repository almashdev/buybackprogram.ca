// This site's forms: server-side validation and the confirmation words.
// The device quote (lead-form), business sale (business-sales) and contact
// forms post the almash contact payload (name, email, phone, inquiry,
// form_data) plus `form` to /api/contact.
import { z } from "zod"
import { isHoneypotFilled } from "@/lib/honeypot"
import { saveLead, type ConfirmationWords, type LeadDeps, type LeadResult } from "@/lib/leads"
import { stripControl } from "@/lib/text"

/** A single-line field: control characters become spaces before validation. */
const line = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" ? stripControl(v) : v), schema)
const optionalText = (max: number) => line(z.string().trim().max(max).optional().default(""))
const multiline = (max: number) => z.string().trim().max(max).optional().default("")

const base = {
  name: line(z.string().trim().min(1, "Name is required").max(200)),
  email: line(z.string().trim().toLowerCase().email("Enter a valid email").max(254)),
  phone: optionalText(40),
}

export const contactSchema = z.discriminatedUnion("form", [
  z.object({
    form: z.literal("device_quote"),
    ...base,
    inquiry: line(z.string().trim().min(1, "Device model is required").max(200)),
    form_data: z.object({ storage: optionalText(40), condition: optionalText(40), notes: multiline(5000) }),
  }),
  z.object({
    form: z.literal("business_sale"),
    ...base,
    inquiry: line(z.string().trim().min(1, "Device types are required").max(500)),
    form_data: z.object({ companyName: line(z.string().trim().min(1, "Company name is required").max(200)), deviceCount: optionalText(40), notes: multiline(5000) }),
  }),
  z.object({
    form: z.literal("contact"),
    ...base,
    inquiry: z.string().trim().min(1, "Message is required").max(5000),
    form_data: z.object({}).optional().default({}),
  }),
])

// Words copied from the almash build (lib/email-templates.ts, buybackprogram confirmation).
const WORDS: ConfirmationWords = {
  subject: "Thanks for reaching out to BuyBack Program!",
  intro: "Thanks for contacting BuyBack Program. We have received your message and will be in touch shortly with next steps.",
  outro: "We buy used iPhones, Androids, iPads, and MacBooks. Drop off locally across the GTA or ship to us. Payment the same day, no listings, no waiting. Reply to this email with any questions.",
  cta: "Get an Estimate",
}

export async function submitContact(body: unknown, deps: LeadDeps): Promise<LeadResult> {
  if (isHoneypotFilled(body)) return { ok: true, id: "", emailed: false }
  const parsed = contactSchema.safeParse(body)
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message ?? "Invalid form" }
  }
  const f = parsed.data
  let message = f.inquiry
  let formData: Record<string, unknown> = {}
  if (f.form === "device_quote") {
    message = f.form_data.notes
    formData = { device: f.inquiry, storage: f.form_data.storage, condition: f.form_data.condition }
  } else if (f.form === "business_sale") {
    message = f.form_data.notes
    formData = { company: f.form_data.companyName, device_count: f.form_data.deviceCount, device_types: f.inquiry }
  }
  return saveLead(
    { form: f.form, name: f.name, email: f.email, phone: f.phone, message, form_data: formData },
    WORDS,
    deps
  )
}
