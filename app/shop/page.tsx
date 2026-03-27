import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Navigation } from '@/components/navigation'
import { Footer } from '@/components/footer'
import { ShopFilters } from '@/components/shop/shop-filters'

const CONDITION_LABELS: Record<string, string> = {
  new: 'New',
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; brand?: string; condition?: string; max?: string }>
}) {
  const { type, brand, condition, max } = await searchParams
  const supabase = createServiceClient()

  let query = supabase
    .from('bbp_resale_inventory')
    .select('*')
    .eq('available', true)
    .order('created_at', { ascending: false })

  if (type) query = query.eq('device_type', type)
  if (brand) query = query.ilike('brand', brand)
  if (condition) query = query.eq('condition', condition)
  if (max) query = query.lte('price_cad', parseFloat(max))

  const { data: items } = await query

  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Refurbished Devices</h1>
            <p className="text-gray-500">Quality-checked phones, tablets, and laptops at fair prices.</p>
          </div>

          <ShopFilters />

          {!items?.length && (
            <div className="text-center py-20 text-gray-400">
              <p className="text-lg mb-2">No devices available right now</p>
              <p className="text-sm">Check back soon — we add new listings regularly.</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items?.map((item: any) => (
              <Link
                key={item.id}
                href={`/shop/${item.id}`}
                className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
              >
                <div className="aspect-square bg-gray-100 relative">
                  {item.photos?.[0] ? (
                    <img
                      src={item.photos[0]}
                      alt={`${item.brand} ${item.model}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300 text-4xl">📱</div>
                  )}
                  <span className="absolute top-2 left-2 bg-white text-gray-700 text-xs font-medium px-2 py-0.5 rounded-full border border-gray-200 capitalize">
                    {CONDITION_LABELS[item.condition] ?? item.condition}
                  </span>
                </div>
                <div className="p-4">
                  <p className="text-xs text-gray-400 capitalize mb-0.5">{item.device_type}</p>
                  <h3 className="font-semibold text-gray-900 leading-snug">
                    {item.brand} {item.model}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {[item.storage_gb ? `${item.storage_gb}GB` : '', item.carrier, item.color].filter(Boolean).join(' · ')}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-lg font-bold text-gray-900">${item.price_cad}</span>
                    <span className="text-xs text-gray-400">CAD</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
