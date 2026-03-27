'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function B2BToggle({ clientId, isBusiness }: { clientId: string; isBusiness: boolean }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function toggle() {
    setLoading(true)
    await fetch('/api/admin/clients', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: clientId, is_business: !isBusiness }),
    })
    setLoading(false)
    router.refresh()
  }

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className={`px-2 py-0.5 rounded-full text-xs transition-colors ${
        isBusiness ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
      }`}
    >
      {isBusiness ? 'B2B' : 'B2C'}
    </button>
  )
}
