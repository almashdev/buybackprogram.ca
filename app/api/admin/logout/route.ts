import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

export async function POST() {
  const cookieStore = await cookies()
  cookieStore.delete({ name: 'admin_auth', path: '/admin' })
  return NextResponse.json({ ok: true })
}
