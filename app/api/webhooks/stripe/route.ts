import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { stripe } from '@/lib/stripe'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function POST(request: Request) {
  const body = await request.text()
  const headersList = await headers()
  const sig = headersList.get('stripe-signature')

  if (!sig) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  let event
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err: any) {
    return NextResponse.json({ error: `Webhook error: ${err.message}` }, { status: 400 })
  }

  const supabase = createServiceClient()

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as any
    const inventory_id = session.metadata?.inventory_id

    if (!inventory_id) return NextResponse.json({ received: true })

    const customerEmail = session.customer_details?.email ?? ''
    const customerName = session.customer_details?.name ?? ''
    const shippingAddress = session.shipping_details?.address ?? {}
    const totalCad = session.amount_total / 100

    // Generate order number
    const { count } = await supabase
      .from('bbp_resale_orders')
      .select('*', { count: 'exact', head: true })

    const year = new Date().getFullYear()
    const order_number = `RO-${year}-${String((count ?? 0) + 1).padStart(3, '0')}`

    // Create order record
    await supabase.from('bbp_resale_orders').insert({
      order_number,
      inventory_id,
      customer_email: customerEmail,
      customer_name: customerName,
      shipping_address: shippingAddress,
      total_cad: totalCad,
      stripe_payment_intent_id: session.payment_intent,
      stripe_session_id: session.id,
      status: 'paid',
    })

    // Confirm item is still marked unavailable
    await supabase
      .from('bbp_resale_inventory')
      .update({ available: false })
      .eq('id', inventory_id)

    // Fetch device info for email
    const { data: item } = await supabase
      .from('bbp_resale_inventory')
      .select('brand, model, storage_gb')
      .eq('id', inventory_id)
      .single()

    await notifyEmail('device_purchase_confirmed', customerEmail, {
      order_number,
      device: item,
      total_cad: totalCad,
      shipping_address: shippingAddress,
    })
  }

  if (event.type === 'payment_intent.payment_failed') {
    const pi = event.data.object as any
    // Find any checkout session with this payment_intent and revert availability
    const sessions = await stripe.checkout.sessions.list({
      payment_intent: pi.id,
      limit: 1,
    })
    const session = sessions.data[0]
    if (session?.metadata?.inventory_id) {
      await supabase
        .from('bbp_resale_inventory')
        .update({ available: true })
        .eq('id', session.metadata.inventory_id)
    }
  }

  return NextResponse.json({ received: true })
}
