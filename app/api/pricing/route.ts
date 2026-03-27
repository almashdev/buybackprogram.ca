import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('bbp_pricing_multipliers')
    .select('*')
    .eq('active', true)
    .order('device_type')
    .order('brand')
    .order('model')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ data }, { headers: { 'Cache-Control': 'public, s-maxage=60' } })
}
