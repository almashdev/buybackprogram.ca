import { createServiceClient } from '@/lib/supabase/server'
import { ShipOrderButton } from '@/components/admin/ship-order-button'

export default async function OrdersPage() {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('bbp_resale_orders')
    .select('*, bbp_resale_inventory(brand, model, storage_gb)')
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Resale Orders</h1>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Order</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Device</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Customer</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Total</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Date</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {data?.map((order: any) => (
              <tr key={order.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{order.order_number}</td>
                <td className="px-4 py-3 text-gray-700">
                  {order.bbp_resale_inventory
                    ? `${order.bbp_resale_inventory.brand} ${order.bbp_resale_inventory.model}${order.bbp_resale_inventory.storage_gb ? ' ' + order.bbp_resale_inventory.storage_gb + 'GB' : ''}`
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  <div>{order.customer_name || '—'}</div>
                  <div className="text-xs text-gray-400">{order.customer_email}</div>
                </td>
                <td className="px-4 py-3 font-medium">${order.total_cad}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs capitalize ${
                    order.status === 'paid' ? 'bg-yellow-100 text-yellow-800' :
                    order.status === 'shipped' ? 'bg-blue-100 text-blue-800' :
                    'bg-green-100 text-green-800'
                  }`}>
                    {order.status}
                  </span>
                  {order.tracking_number && (
                    <div className="text-xs text-gray-400 mt-0.5">{order.tracking_number}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">
                  {new Date(order.created_at).toLocaleDateString('en-CA')}
                </td>
                <td className="px-4 py-3">
                  {order.status === 'paid' && (
                    <ShipOrderButton orderId={order.id} />
                  )}
                </td>
              </tr>
            ))}
            {!data?.length && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">No orders yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
