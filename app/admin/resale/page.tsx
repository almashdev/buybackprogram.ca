import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function ResalePage() {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('bbp_resale_inventory')
    .select('*, bbp_resale_orders(order_number, customer_email, status, total_cad)')
    .order('created_at', { ascending: false })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Resale Inventory</h1>
        <Link
          href="/admin/resale/new"
          className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800"
        >
          + New Listing
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Device</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Condition</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Price</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Source</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {data?.map((item: any) => (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {item.photos?.[0] && (
                      <img src={item.photos[0]} alt="" className="w-10 h-10 rounded-lg object-cover border border-gray-100" />
                    )}
                    <div>
                      <div className="font-medium text-gray-900">{item.brand} {item.model}</div>
                      <div className="text-xs text-gray-400">{item.storage_gb ? `${item.storage_gb}GB` : ''} {item.carrier || ''} {item.color || ''}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 capitalize text-gray-600">{item.condition}</td>
                <td className="px-4 py-3 font-medium">${item.price_cad}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs capitalize ${item.source === 'buyback' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                    {item.source}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {item.available ? (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">Available</span>
                  ) : (
                    <div>
                      <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">Sold</span>
                      {item.bbp_resale_orders?.[0] && (
                        <div className="text-xs text-gray-400 mt-0.5">{item.bbp_resale_orders[0].customer_email}</div>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/admin/resale/${item.id}`} className="text-sm text-blue-600 hover:underline">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {!data?.length && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">No listings yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
