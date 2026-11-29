// The visitor's IP as a salted SHA-256, so leads can be counted per visitor
// without storing the address. The salt is a server secret (LEAD_IP_SALT);
// until it is set, the Supabase service key serves as the salt.
import { createHash } from "node:crypto"

export function clientIpHash(headers: Headers, env: Record<string, string | undefined> = process.env): string | undefined {
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const salt = env.LEAD_IP_SALT || env.SUPABASE_SERVICE_ROLE_KEY
  if (!ip) return undefined
  if (!salt) {
    console.error("[leads] no LEAD_IP_SALT: the per-IP limit is off")
    return undefined
  }
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex")
}
