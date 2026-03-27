import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const { action, payment_method_preference } = await request.json()
  // action: 'accept' | 'decline'

  if (!['accept', 'decline'].includes(action)) {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  const supabase = createServiceClient()

  // Verify the submission is in 'quoted' status
  const { data: submission } = await supabase
    .from('bbp_submissions')
    .select('*')
    .eq('id', id)
    .single()

  if (!submission) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (submission.status !== 'quoted') {
    return NextResponse.json({ error: 'Submission is not in quoted status' }, { status: 409 })
  }

  const newStatus = action === 'accept' ? 'accepted' : 'declined'
  const updatePayload: any = { status: newStatus, updated_at: new Date().toISOString() }
  if (payment_method_preference) updatePayload.notes = `Payment preference: ${payment_method_preference}`

  await supabase
    .from('bbp_submissions')
    .update(updatePayload)
    .eq('id', id)

  const emailType = action === 'accept' ? 'quote_accepted' : 'quote_declined'
  await notifyEmail(emailType, submission.client_email, {
    submission_number: submission.submission_number,
  })

  return NextResponse.json({ ok: true, status: newStatus })
}
