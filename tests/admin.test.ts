import assert from "node:assert/strict"
import { test } from "node:test"
import { NextRequest } from "next/server"
import { getAdminUser } from "@/lib/admin"
import { fakeDb } from "./fake-db"

test("no signed-in user is not an Admin", async () => {
  assert.equal(await getAdminUser(fakeDb({ user: null }).db), null)
})

test("a signed-in user without the Admin role is not an Admin", async () => {
  assert.equal(await getAdminUser(fakeDb({ user: { id: "u1" }, adminIds: ["u2"] }).db), null)
})

test("a signed-in user in admin_users is an Admin", async () => {
  const user = await getAdminUser(fakeDb({ user: { id: "u1", email: "a@example.test" }, adminIds: ["u1"] }).db)
  assert.equal(user?.id, "u1")
})

test("middleware sends a visitor with no session from /admin to /admin/login", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:9"
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "test-anon-key"
  const { middleware, config } = await import("@/middleware")
  assert.deepEqual(config.matcher, ["/admin/:path*"])

  for (const path of ["/admin", "/admin/leads/11111111-1111-4111-8111-111111111111"]) {
    const res = await middleware(new NextRequest(`https://site.test${path}`))
    assert.equal(res.status, 307, path)
    assert.equal(new URL(res.headers.get("location")!).pathname, "/admin/login")
  }
  const login = await middleware(new NextRequest("https://site.test/admin/login"))
  assert.equal(login.headers.get("location"), null)
})
