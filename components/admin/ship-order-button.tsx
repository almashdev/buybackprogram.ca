'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function ShipOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [tracking, setTracking] = useState('')
  const [carrier, setCarrier] = useState('Canada Post')
  const [loading, setLoading] = useState(false)

  async function submit() {
    setLoading(true)
    await fetch(`/api/admin/orders/${orderId}/ship`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tracking_number: tracking, carrier }),
    })
    setOpen(false)
    setLoading(false)
    router.refresh()
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="px-3 py-1 bg-blue-600 text-white rounded text-xs font-medium hover:bg-blue-700"
      >
        Mark Shipped
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-2 min-w-[200px]">
      <input
        value={tracking}
        onChange={(e) => setTracking(e.target.value)}
        placeholder="Tracking number"
        className="px-2 py-1 border border-gray-300 rounded text-xs"
      />
      <select
        value={carrier}
        onChange={(e) => setCarrier(e.target.value)}
        className="px-2 py-1 border border-gray-300 rounded text-xs"
      >
        {['Canada Post', 'UPS', 'FedEx', 'Purolator', 'Other'].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <div className="flex gap-1">
        <button onClick={submit} disabled={loading || !tracking} className="px-2 py-1 bg-blue-600 text-white rounded text-xs disabled:opacity-50">
          {loading ? '…' : 'Save'}
        </button>
        <button onClick={() => setOpen(false)} className="px-2 py-1 border rounded text-xs">Cancel</button>
      </div>
    </div>
  )
}
