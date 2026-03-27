'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function QuoteActions({ submissionId }: { submissionId: string }) {
  const router = useRouter()
  const [paymentMethod, setPaymentMethod] = useState('interac')
  const [loading, setLoading] = useState(false)

  async function respond(action: 'accept' | 'decline') {
    setLoading(true)
    await fetch(`/api/submissions/${submissionId}/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payment_method_preference: action === 'accept' ? paymentMethod : undefined }),
    })
    setLoading(false)
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Preferred payment method</label>
        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
        >
          <option value="cash">Cash</option>
          <option value="interac">Interac e-Transfer</option>
          <option value="crypto">Crypto</option>
          <option value="cheque">Cheque</option>
        </select>
      </div>
      <div className="flex gap-3">
        <button
          onClick={() => respond('accept')}
          disabled={loading}
          className="flex-1 bg-green-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
        >
          Accept Quote
        </button>
        <button
          onClick={() => respond('decline')}
          disabled={loading}
          className="flex-1 border border-red-300 text-red-600 py-2.5 rounded-lg text-sm font-medium hover:bg-red-50 disabled:opacity-50"
        >
          Decline
        </button>
      </div>
    </div>
  )
}
