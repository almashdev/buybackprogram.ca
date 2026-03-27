'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useCallback } from 'react'

const DEVICE_TYPES = ['phone', 'tablet', 'laptop', 'other']
const CONDITIONS = ['new', 'excellent', 'good', 'fair', 'poor']

export function ShopFilters() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const setParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value) {
        params.set(key, value)
      } else {
        params.delete(key)
      }
      router.push(`${pathname}?${params.toString()}`)
    },
    [router, pathname, searchParams]
  )

  const type = searchParams.get('type') ?? ''
  const condition = searchParams.get('condition') ?? ''
  const max = searchParams.get('max') ?? ''

  return (
    <div className="flex flex-wrap gap-3 mb-6">
      <select
        value={type}
        onChange={(e) => setParam('type', e.target.value)}
        className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700"
      >
        <option value="">All Types</option>
        {DEVICE_TYPES.map((t) => (
          <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>
        ))}
      </select>

      <select
        value={condition}
        onChange={(e) => setParam('condition', e.target.value)}
        className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700"
      >
        <option value="">All Conditions</option>
        {CONDITIONS.map((c) => (
          <option key={c} value={c} className="capitalize">{c.charAt(0).toUpperCase() + c.slice(1)}</option>
        ))}
      </select>

      <select
        value={max}
        onChange={(e) => setParam('max', e.target.value)}
        className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700"
      >
        <option value="">Any Price</option>
        <option value="200">Under $200</option>
        <option value="500">Under $500</option>
        <option value="800">Under $800</option>
        <option value="1200">Under $1,200</option>
      </select>

      {(type || condition || max) && (
        <button
          onClick={() => router.push(pathname)}
          className="px-3 py-2 text-sm text-gray-500 hover:text-gray-900 underline"
        >
          Clear filters
        </button>
      )}
    </div>
  )
}
