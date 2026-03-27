import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'

async function requireAdmin() {
  const cookieStore = await cookies()
  return cookieStore.get('admin_auth')?.value === '1'
}

export async function GET(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const device_type = searchParams.get('device_type')

  const supabase = createServiceClient()
  let query = supabase
    .from('bbp_submissions')
    .select(`
      *,
      bbp_submission_devices(*)
    `)
    .order('created_at', { ascending: false })

  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let result = data
  if (device_type) {
    result = data.filter((s: any) =>
      s.bbp_submission_devices?.some((d: any) => d.device_type === device_type)
    )
  }

  return NextResponse.json({ data: result })
}
