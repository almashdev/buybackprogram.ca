import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe'

export async function POST(request: Request) {
  const { inventory_id } = await request.json()

  if (!inventory_id) {
    return NextResponse.json({ error: 'Missing inventory_id' }, { status: 400 })
  }

  const supabase = createServiceClient()

  // Fetch item and verify it's available
  const { data: item, error } = await supabase
    .from('bbp_resale_inventory')
    .select('*')
    .eq('id', inventory_id)
    .eq('available', true)
    .single()

  if (error || !item) {
    return NextResponse.json({ error: 'Item not available' }, { status: 409 })
  }

  // Mark as unavailable immediately to prevent double-purchase
  await supabase
    .from('bbp_resale_inventory')
    .update({ available: false })
    .eq('id', inventory_id)

  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  let price_id = item.stripe_price_id
  if (!price_id) {
    const stripePrice = await stripe.prices.create({
      currency: 'cad',
      unit_amount: Math.round(item.price_cad * 100),
      product_data: {
        name: `${item.brand} ${item.model}${item.storage_gb ? ' ' + item.storage_gb + 'GB' : ''} (${item.condition})`,
        images: item.photos?.length ? [item.photos[0]] : [],
      },
    })
    price_id = stripePrice.id
    await supabase
      .from('bbp_resale_inventory')
      .update({ stripe_price_id: price_id })
      .eq('id', inventory_id)
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price: price_id, quantity: 1 }],
      shipping_address_collection: {
        allowed_countries: ['CA'],
      },
      success_url: `${appUrl}/shop/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/shop/${inventory_id}?cancelled=true`,
      metadata: { inventory_id },
    })

    return NextResponse.json({ url: session.url })
  } catch (err) {
    // Revert availability if checkout creation fails
    await supabase
      .from('bbp_resale_inventory')
      .update({ available: true })
      .eq('id', inventory_id)
    throw err
  }
}
