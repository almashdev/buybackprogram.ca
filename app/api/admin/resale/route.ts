import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe'

async function requireAdmin() {
  const cookieStore = await cookies()
  return cookieStore.get('admin_auth')?.value === '1'
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('bbp_resale_inventory')
    .select('*, bbp_resale_orders(*)')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ data })
}

export async function POST(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const supabase = createServiceClient()

  // Create Stripe price if no stripe_price_id provided
  let stripe_price_id = body.stripe_price_id
  if (!stripe_price_id) {
    const stripePrice = await stripe.prices.create({
      currency: 'cad',
      unit_amount: Math.round(body.price_cad * 100),
      product_data: {
        name: `${body.brand} ${body.model} ${body.storage_gb ? body.storage_gb + 'GB' : ''} (${body.condition})`.trim(),
      },
    })
    stripe_price_id = stripePrice.id
  }

  const { data, error } = await supabase
    .from('bbp_resale_inventory')
    .insert({ ...body, stripe_price_id })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ data }, { status: 201 })
}
