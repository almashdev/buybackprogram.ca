import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

async function requireAdmin() {
  const cookieStore = await cookies()
  return cookieStore.get('admin_auth')?.value === '1'
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('bbp_submissions')
    .select(`*, bbp_submission_devices(*), bbp_payouts(*)`)
    .eq('id', id)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ data })
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()
  const supabase = createServiceClient()

  // Fetch current submission for email data
  const { data: current } = await supabase
    .from('bbp_submissions')
    .select('*')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('bbp_submissions')
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Trigger emails on status change
  if (body.status && current && body.status !== current.status) {
    const emailMap: Record<string, string> = {
      received: 'device_received',
      inspected: 'inspection_complete',
    }
    const emailType = emailMap[body.status]
    if (emailType) {
      await notifyEmail(emailType, current.client_email, {
        submission_number: current.submission_number,
        status: body.status,
      })
    }
  }

  // Handle quote being set — trigger quote_offered
  if (body.devices_quoted && current) {
    await notifyEmail('quote_offered', current.client_email, {
      submission_number: current.submission_number,
    })
  }

  return NextResponse.json({ data })
}
