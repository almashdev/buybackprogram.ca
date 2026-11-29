"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { getAdminUser } from "@/lib/admin"
import { leadUpdateSchema } from "@/lib/leads"
import { createClient } from "@/lib/supabase/server"

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  if (!email || !password) redirect("/admin/login?error=missing")

  const db = await createClient()
  const { error } = await db.auth.signInWithPassword({ email, password })
  if (error) redirect("/admin/login?error=invalid")
  if (!(await getAdminUser(db))) {
    await db.auth.signOut()
    redirect("/admin/login?error=not_admin")
  }
  redirect("/admin")
}

export async function signOut() {
  const db = await createClient()
  await db.auth.signOut()
  redirect("/admin/login")
}

export async function updateLead(formData: FormData) {
  const db = await createClient()
  if (!(await getAdminUser(db))) redirect("/admin/login")

  const parsed = leadUpdateSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) redirect("/admin?error=invalid")

  const { id, status, notes } = parsed.data
  // The user's own client: RLS allows Admins to change status and notes only.
  const { error } = await db.from("leads").update({ status, notes: notes || null }).eq("id", id)
  if (error) redirect(`/admin/leads/${id}?error=save`)
  revalidatePath("/admin")
  redirect(`/admin/leads/${id}?saved=1`)
}
