import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

async function requireAdmin() {
  const cookieStore = await cookies()
  return cookieStore.get('admin_auth')?.value === '1'
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const { amount_cad, method, notes } = await request.json()
  const supabase = createServiceClient()

  // Get submission
  const { data: submission } = await supabase
    .from('bbp_submissions')
    .select('*')
    .eq('id', id)
    .single()

  if (!submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 })
  }

  // Insert payout record
  const { data: payout, error } = await supabase
    .from('bbp_payouts')
    .insert({
      submission_id: id,
      client_email: submission.client_email,
      amount_cad,
      method,
      paid_at: new Date().toISOString(),
      notes,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Update submission status to paid
  await supabase
    .from('bbp_submissions')
    .update({ status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', id)

  await notifyEmail('payment_sent', submission.client_email, {
    submission_number: submission.submission_number,
    amount_cad,
    method,
  })

  return NextResponse.json({ data: payout })
}
