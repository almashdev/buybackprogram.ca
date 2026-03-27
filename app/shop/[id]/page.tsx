import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { Navigation } from '@/components/navigation'
import { Footer } from '@/components/footer'
import { BuyNowButton } from '@/components/shop/buy-now-button'

const CONDITION_LABELS: Record<string, string> = {
  new: 'New / Sealed',
  excellent: 'Excellent — near perfect condition',
  good: 'Good — minor wear, fully functional',
  fair: 'Fair — noticeable wear, fully functional',
  poor: 'Poor — heavy wear or cosmetic damage',
}

export default async function DeviceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ cancelled?: string }>
}) {
  const { id } = await params
  const { cancelled } = await searchParams
  const supabase = createServiceClient()

  const { data: item } = await supabase
    .from('bbp_resale_inventory')
    .select('*')
    .eq('id', id)
    .single()

  if (!item) notFound()

  const specs = [
    { label: 'Type', value: item.device_type },
    { label: 'Brand', value: item.brand },
    { label: 'Model', value: item.model },
    item.storage_gb ? { label: 'Storage', value: `${item.storage_gb}GB` } : null,
    item.carrier ? { label: 'Carrier', value: item.carrier } : null,
    item.color ? { label: 'Color', value: item.color } : null,
    { label: 'Condition', value: CONDITION_LABELS[item.condition] ?? item.condition },
  ].filter(Boolean) as { label: string; value: string }[]

  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 py-12">
          <a href="/shop" className="text-sm text-gray-500 hover:text-gray-900 mb-6 inline-block">← Back to Shop</a>

          {cancelled === 'true' && (
            <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-800">
              Checkout was cancelled. The device is available again.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            {/* Photos */}
            <div>
              {item.photos?.[0] ? (
                <div className="space-y-3">
                  <img
                    src={item.photos[0]}
                    alt={`${item.brand} ${item.model}`}
                    className="w-full rounded-2xl object-cover aspect-square bg-gray-100"
                  />
                  {item.photos.length > 1 && (
                    <div className="grid grid-cols-4 gap-2">
                      {item.photos.slice(1).map((url: string, i: number) => (
                        <img key={i} src={url} alt="" className="rounded-lg object-cover aspect-square bg-gray-100" />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="aspect-square bg-gray-100 rounded-2xl flex items-center justify-center text-gray-300 text-8xl">
                  📱
                </div>
              )}
            </div>

            {/* Details */}
            <div>
              <p className="text-sm text-gray-400 capitalize mb-1">{item.device_type}</p>
              <h1 className="text-3xl font-bold text-gray-900 mb-1">{item.brand} {item.model}</h1>
              <p className="text-gray-400 text-sm mb-4">
                {[item.storage_gb ? `${item.storage_gb}GB` : '', item.carrier, item.color].filter(Boolean).join(' · ')}
              </p>

              <div className="text-4xl font-bold text-gray-900 mb-2">${item.price_cad} <span className="text-lg font-normal text-gray-400">CAD</span></div>
              <p className="text-sm text-gray-500 mb-6">Free shipping across Canada</p>

              {item.available ? (
                <BuyNowButton inventoryId={item.id} />
              ) : (
                <div className="w-full py-4 bg-gray-100 text-gray-500 rounded-xl text-center font-medium">
                  Sold Out
                </div>
              )}

              {item.description && (
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <h2 className="font-semibold text-gray-900 mb-2">Description</h2>
                  <p className="text-sm text-gray-600 leading-relaxed">{item.description}</p>
                </div>
              )}

              <div className="mt-6 pt-6 border-t border-gray-200">
                <h2 className="font-semibold text-gray-900 mb-3">Specifications</h2>
                <dl className="space-y-2">
                  {specs.map(({ label, value }) => (
                    <div key={label} className="flex gap-3 text-sm">
                      <dt className="text-gray-500 w-24 shrink-0">{label}</dt>
                      <dd className="text-gray-900 capitalize">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="mt-6 pt-6 border-t border-gray-200 text-sm text-gray-500 space-y-1">
                <p>✓ 30-day return policy</p>
                <p>✓ Ships within 1–2 business days</p>
                <p>✓ Secure checkout via Stripe</p>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
