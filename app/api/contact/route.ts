import { NextResponse } from "next/server"
import { createServiceClient } from "@/lib/supabase/server"
import { clientIpHash } from "@/lib/client-ip"
import { sendEmail } from "@/lib/email/send"
import { submitContact } from "@/lib/forms"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
  const result = await submitContact(body, {
    db: createServiceClient(),
    send: (m) => sendEmail(m),
    ipHash: clientIpHash(request.headers),
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ success: true }, { status: 201 })
}
