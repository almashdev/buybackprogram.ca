// Copied from the almash build (app/admin/contacts/page.tsx STATUS_COLORS).
import type { LeadStatus } from "@/lib/leads"

export const STATUS_COLORS: Record<LeadStatus, string> = {
  new: "bg-blue-100 text-blue-800",
  quoted: "bg-yellow-100 text-yellow-800",
  follow_up_1: "bg-orange-100 text-orange-800",
  follow_up_2: "bg-orange-100 text-orange-800",
  follow_up_3: "bg-red-100 text-red-800",
  closed_won: "bg-green-100 text-green-800",
  closed_lost: "bg-zinc-500/20 text-gray-500",
}

export function statusLabel(status: string): string {
  return status.replace(/_/g, " ")
}
