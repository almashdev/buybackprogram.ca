import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

function generateSubmissionNumber(count: number) {
  const year = new Date().getFullYear()
  return `BBP-${year}-${String(count + 1).padStart(3, '0')}`
}

export async function POST(request: Request) {
  const body = await request.json()
  const { client_email, client_name, devices, is_b2b, company_name, notes } = body

  if (!client_email || !devices?.length) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const supabase = createServiceClient()

  // Upsert client record (only if email provided; link auth_user_id if session exists)
  let clientId: string | null = null
  const { data: existingClient } = await supabase
    .from('bbp_clients')
    .select('id')
    .eq('email', client_email)
    .maybeSingle()

  if (existingClient) {
    clientId = existingClient.id
    if (client_name) {
      await supabase.from('bbp_clients').update({ name: client_name }).eq('id', clientId)
    }
  } else {
    const { data: newClient } = await supabase
      .from('bbp_clients')
      .insert({ email: client_email, name: client_name, is_business: is_b2b, company_name })
      .select('id')
      .single()
    clientId = newClient?.id ?? null
  }

  // Generate submission number
  const { count } = await supabase
    .from('bbp_submissions')
    .select('*', { count: 'exact', head: true })

  const submission_number = generateSubmissionNumber(count ?? 0)

  // Insert submission
  const { data: submission, error: subError } = await supabase
    .from('bbp_submissions')
    .insert({
      submission_number,
      client_id: clientId,
      client_email,
      client_name,
      status: 'submitted',
      is_b2b: is_b2b ?? false,
      company_name,
      notes,
    })
    .select()
    .single()

  if (subError) return NextResponse.json({ error: subError.message }, { status: 500 })

  // Insert devices
  const deviceInserts = devices.map((d: any) => ({
    submission_id: submission.id,
    device_type: d.device_type,
    brand: d.brand,
    model: d.model,
    storage_gb: d.storage_gb,
    condition: d.condition,
    carrier: d.carrier,
    imei: d.imei,
    photo_urls: d.photo_urls ?? [],
    auto_quoted_price_cad: d.auto_quoted_price_cad,
    notes: d.notes,
  }))

  const { error: devError } = await supabase
    .from('bbp_submission_devices')
    .insert(deviceInserts)

  if (devError) return NextResponse.json({ error: devError.message }, { status: 500 })

  await notifyEmail('submission_received', client_email, {
    submission_number,
    client_name,
    device_count: devices.length,
  })

  return NextResponse.json({ data: { id: submission.id, submission_number } }, { status: 201 })
}

export async function GET(request: Request) {
  // Authenticated client fetches their own submissions
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const serviceSupa = createServiceClient()
  const { data, error } = await serviceSupa
    .from('bbp_submissions')
    .select('*, bbp_submission_devices(*), bbp_payouts(*)')
    .eq('client_email', user.email)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ data })
}
