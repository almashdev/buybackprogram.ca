'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const CONDITIONS = ['new', 'excellent', 'good', 'fair', 'poor']

export function ResaleForm({ buybackDevices, initialData }: { buybackDevices?: any[]; initialData?: any }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [source, setSource] = useState<'manual' | 'buyback'>(initialData?.source ?? 'manual')
  const [selectedDevice, setSelectedDevice] = useState('')
  const [form, setForm] = useState({
    device_type: initialData?.device_type ?? 'phone',
    brand: initialData?.brand ?? '',
    model: initialData?.model ?? '',
    storage_gb: initialData?.storage_gb ?? '',
    condition: initialData?.condition ?? 'good',
    carrier: initialData?.carrier ?? '',
    color: initialData?.color ?? '',
    description: initialData?.description ?? '',
    price_cad: initialData?.price_cad ?? '',
    stripe_price_id: initialData?.stripe_price_id ?? '',
  })

  function handleDeviceSelect(deviceId: string) {
    setSelectedDevice(deviceId)
    const device = buybackDevices?.find((d) => d.id === deviceId)
    if (device) {
      setForm((prev) => ({
        ...prev,
        device_type: device.device_type,
        brand: device.brand,
        model: device.model,
        storage_gb: device.storage_gb ?? '',
        condition: device.condition,
        carrier: device.carrier ?? '',
      }))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const payload: any = {
      ...form,
      storage_gb: form.storage_gb ? parseInt(String(form.storage_gb)) : null,
      price_cad: parseFloat(String(form.price_cad)),
      source,
    }
    if (source === 'buyback' && selectedDevice) {
      payload.submission_device_id = selectedDevice
    }

    const url = initialData ? `/api/admin/resale/${initialData.id}` : '/api/admin/resale'
    const method = initialData ? 'PATCH' : 'POST'

    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    router.push('/admin/resale')
    router.refresh()
  }

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
      {/* Source */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Source</h2>
        <div className="flex gap-3">
          {(['manual', 'buyback'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors capitalize ${
                source === s ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-400'
              }`}
            >
              {s === 'manual' ? 'Manual Entry' : 'From Buyback'}
            </button>
          ))}
        </div>

        {source === 'buyback' && buybackDevices && buybackDevices.length > 0 && (
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Select Buyback Device</label>
            <select
              value={selectedDevice}
              onChange={(e) => handleDeviceSelect(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="">Select a device…</option>
              {buybackDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.bbp_submissions?.submission_number} — {d.brand} {d.model} {d.storage_gb ? `${d.storage_gb}GB` : ''} ({d.condition})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Device details */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Device Details</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select value={form.device_type} onChange={set('device_type')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              {['phone', 'tablet', 'laptop', 'other'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
            <input value={form.brand} onChange={set('brand')} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Apple" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
            <input value={form.model} onChange={set('model')} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="iPhone 15 Pro" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Storage (GB)</label>
            <input type="number" value={form.storage_gb} onChange={set('storage_gb')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="128" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Condition</label>
            <select value={form.condition} onChange={set('condition')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Carrier</label>
            <input value={form.carrier} onChange={set('carrier')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Unlocked" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
            <input value={form.color} onChange={set('color')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Black Titanium" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sale Price (CAD)</label>
            <input type="number" step="0.01" value={form.price_cad} onChange={set('price_cad')} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="499.99" />
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea value={form.description} onChange={set('description')} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none" placeholder="Condition details, accessories included, etc." />
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Stripe Price ID (optional — leave blank to auto-create)</label>
            <input value={form.stripe_price_id} onChange={set('stripe_price_id')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono" placeholder="price_xxx" />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          {loading ? 'Saving…' : initialData ? 'Update Listing' : 'Create Listing'}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-6 py-2.5 border border-gray-200 text-gray-600 rounded-lg text-sm hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
