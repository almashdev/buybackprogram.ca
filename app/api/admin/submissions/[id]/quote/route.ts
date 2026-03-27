import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

async function requireAdmin() {
  const cookieStore = await cookies()
  return cookieStore.get('admin_auth')?.value === '1'
}

// POST: admin sets quoted prices on devices and moves submission to 'quoted'
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  // devices: [{ device_id, admin_quoted_price_cad }]
  const { devices } = await request.json()
  const supabase = createServiceClient()

  // Update each device quote
  for (const device of devices) {
    await supabase
      .from('bbp_submission_devices')
      .update({ admin_quoted_price_cad: device.admin_quoted_price_cad })
      .eq('id', device.device_id)
  }

  // Move submission to 'quoted' status
  const { data: submission } = await supabase
    .from('bbp_submissions')
    .update({ status: 'quoted', updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (!submission) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  await notifyEmail('quote_offered', submission.client_email, {
    submission_number: submission.submission_number,
  })

  return NextResponse.json({ ok: true })
}
