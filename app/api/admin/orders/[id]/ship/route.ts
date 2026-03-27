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
  const { tracking_number, carrier } = await request.json()
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('bbp_resale_orders')
    .update({
      status: 'shipped',
      tracking_number,
      carrier,
      shipped_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*, bbp_resale_inventory(brand, model)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await notifyEmail('device_shipped', data.customer_email, {
    order_number: data.order_number,
    tracking_number,
    carrier,
    device: data.bbp_resale_inventory,
  })

  return NextResponse.json({ data })
}
