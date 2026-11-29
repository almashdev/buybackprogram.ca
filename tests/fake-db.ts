// A small stand-in for the Supabase client: records inserts and answers
// the calls lib/leads.ts and lib/admin.ts make.
import type { SupabaseClient } from "@supabase/supabase-js"

export interface FakeDbOptions {
  insertError?: string
  user?: { id: string; email?: string } | null
  adminIds?: string[]
  /** Leads already counted for the visitor in the last hour. */
  recentLeads?: number
}

export function fakeDb(opts: FakeDbOptions = {}) {
  const inserts: Record<string, unknown[]> = {}
  const db = {
    auth: {
      getUser: async () => ({ data: { user: opts.user ?? null }, error: null }),
    },
    from(table: string) {
      return {
        insert(row: unknown) {
          const rows = Array.isArray(row) ? row : [row]
          const result = opts.insertError
            ? { data: null, error: { message: opts.insertError } }
            : { data: null, error: null }
          if (!opts.insertError) (inserts[table] ??= []).push(...rows)
          const done = Promise.resolve(result)
          return Object.assign(done, {
            select: () => ({
              single: async () =>
                opts.insertError ? result : { data: { id: "11111111-1111-4111-8111-111111111111" }, error: null },
            }),
          })
        },
        select: () => ({
          eq: (_col: string, value: string) => ({
            gte: async () => ({ count: opts.recentLeads ?? 0, error: null }),
            maybeSingle: async () => ({
              data: (opts.adminIds ?? []).includes(value) ? { user_id: value } : null,
              error: null,
            }),
          }),
        }),
      }
    },
  }
  return { db: db as unknown as SupabaseClient, inserts }
}
