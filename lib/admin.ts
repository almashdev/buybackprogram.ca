import type { SupabaseClient, User } from "@supabase/supabase-js"

/**
 * The signed-in user when they are in admin_users, else null.
 * Pass the user's own client (lib/supabase/server.ts createClient), not the
 * service client: the admin_users RLS policy only shows a user their own row.
 */
export async function getAdminUser(db: SupabaseClient): Promise<User | null> {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return null
  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle()
  if (error || !data) return null
  return user
}
