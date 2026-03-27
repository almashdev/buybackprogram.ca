'use client'

import { useState } from 'react'

export function BuyNowButton({ inventoryId }: { inventoryId: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleBuy() {
    setLoading(true)
    setError('')
    const res = await fetch('/api/checkout/resale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inventory_id: inventoryId }),
    })
    const json = await res.json()
    if (json.url) {
      window.location.href = json.url
    } else {
      setError(json.error ?? 'Unable to start checkout. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div>
      <button
        onClick={handleBuy}
        disabled={loading}
        className="w-full bg-gray-900 text-white py-4 rounded-xl text-base font-semibold hover:bg-gray-800 disabled:opacity-50 transition-colors"
      >
        {loading ? 'Redirecting to checkout…' : 'Buy Now'}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
