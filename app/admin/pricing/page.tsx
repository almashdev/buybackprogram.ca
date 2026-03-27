import { createServiceClient } from '@/lib/supabase/server'
import { PricingTable } from '@/components/admin/pricing-table'

export default async function PricingPage() {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('bbp_pricing_multipliers')
    .select('*')
    .order('device_type')
    .order('brand')
    .order('model')

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Pricing Multipliers</h1>
      </div>
      <PricingTable initialData={data ?? []} />
    </div>
  )
}
