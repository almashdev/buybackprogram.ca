'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

const CONDITIONS = [
  { id: 'new', label: 'New / Sealed' },
  { id: 'excellent', label: 'Excellent' },
  { id: 'good', label: 'Good' },
  { id: 'fair', label: 'Fair' },
  { id: 'poor', label: 'Poor' },
]

const DEVICE_TYPES = ['phone', 'tablet', 'laptop', 'other']

const BLANK_DEVICE = {
  device_type: 'phone',
  brand: '',
  model: '',
  storage_gb: '',
  condition: 'good',
  carrier: 'unlocked',
  imei: '',
  photo_urls: [] as string[],
  auto_quoted_price_cad: null as number | null,
}

export function SubmitBuybackForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [isB2b, setIsB2b] = useState(false)
  const [company, setCompany] = useState('')
  const [devices, setDevices] = useState([{ ...BLANK_DEVICE }])
  const [loading, setLoading] = useState(false)
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null)
  const [error, setError] = useState('')

  // Pre-fill email from Supabase session if logged in
  useEffect(() => {
    const supabase = createBrowserClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) setEmail(user.email)
    })
  }, [])

  // Look up auto-quote for a device
  async function lookupQuote(idx: number, device: typeof BLANK_DEVICE) {
    if (!device.brand || !device.model || !device.condition) return
    const res = await fetch('/api/pricing')
    const { data } = await res.json()
    const match = data?.find(
      (p: any) =>
        p.brand.toLowerCase() === device.brand.toLowerCase() &&
        p.model.toLowerCase() === device.model.toLowerCase() &&
        p.condition.toLowerCase() === device.condition.toLowerCase() &&
        (!device.storage_gb || p.storage_gb === parseInt(device.storage_gb)) &&
        (!device.carrier || p.carrier === device.carrier)
    )
    if (match) {
      updateDevice(idx, 'auto_quoted_price_cad', match.base_price_cad)
    }
  }

  function updateDevice(idx: number, field: string, value: any) {
    setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: value } : d)))
  }

  async function uploadPhoto(idx: number, file: File) {
    setUploadingIdx(idx)
    const supabase = createBrowserClient()
    const path = `${Date.now()}-${file.name.replace(/\s+/g, '-')}`
    const { data, error } = await supabase.storage
      .from('bbp-device-photos')
      .upload(path, file, { cacheControl: '3600' })
    setUploadingIdx(null)
    if (data) {
      const { data: urlData } = supabase.storage.from('bbp-device-photos').getPublicUrl(data.path)
      updateDevice(idx, 'photo_urls', [...devices[idx].photo_urls, urlData.publicUrl])
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email) { setError('Email is required'); return }
    setError('')
    setLoading(true)

    const res = await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_email: email,
        client_name: name,
        is_b2b: isB2b,
        company_name: company,
        devices: devices.map((d) => ({
          ...d,
          storage_gb: d.storage_gb ? parseInt(d.storage_gb) : null,
        })),
      }),
    })

    setLoading(false)
    if (res.ok) {
      const { data } = await res.json()
      router.push(`/account/submissions/${data.id}`)
    } else {
      const { error } = await res.json()
      setError(error ?? 'Something went wrong')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Contact info */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Your Info</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              placeholder="Jane Smith"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-3">
            <input
              type="checkbox"
              id="b2b"
              checked={isB2b}
              onChange={(e) => setIsB2b(e.target.checked)}
              className="rounded"
            />
            <label htmlFor="b2b" className="text-sm text-gray-700">This is a business submission</label>
          </div>
          {isB2b && (
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}
        </div>
      </div>

      {/* Devices */}
      {devices.map((device, idx) => (
        <div key={idx} className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Device {idx + 1}</h2>
            {devices.length > 1 && (
              <button
                type="button"
                onClick={() => setDevices((prev) => prev.filter((_, i) => i !== idx))}
                className="text-sm text-red-500 hover:text-red-700"
              >
                Remove
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Device Type</label>
              <select
                value={device.device_type}
                onChange={(e) => updateDevice(idx, 'device_type', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                {DEVICE_TYPES.map((t) => <option key={t} className="capitalize">{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
              <input
                value={device.brand}
                onChange={(e) => updateDevice(idx, 'brand', e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="Apple"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
              <input
                value={device.model}
                onChange={(e) => updateDevice(idx, 'model', e.target.value)}
                required
                onBlur={() => lookupQuote(idx, { ...device, model: device.model })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="iPhone 15 Pro"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Storage (GB)</label>
              <input
                type="number"
                value={device.storage_gb}
                onChange={(e) => updateDevice(idx, 'storage_gb', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="128"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Condition</label>
              <select
                value={device.condition}
                onChange={(e) => {
                  updateDevice(idx, 'condition', e.target.value)
                  lookupQuote(idx, { ...device, condition: e.target.value })
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                {CONDITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Carrier</label>
              <select
                value={device.carrier}
                onChange={(e) => updateDevice(idx, 'carrier', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="unlocked">Unlocked</option>
                <option value="rogers">Rogers</option>
                <option value="bell">Bell</option>
                <option value="telus">Telus</option>
                <option value="other">Other / Unknown</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">IMEI (optional)</label>
              <input
                value={device.imei}
                onChange={(e) => updateDevice(idx, 'imei', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono"
                placeholder="357xxxxxxxxxxxxxxx"
              />
            </div>
          </div>

          {/* Photos */}
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Photos (up to 5)</label>
            <div className="flex gap-2 flex-wrap">
              {device.photo_urls.map((url, j) => (
                <img key={j} src={url} alt="" className="w-16 h-16 object-cover rounded-lg border border-gray-200" />
              ))}
              {device.photo_urls.length < 5 && (
                <label className={`w-16 h-16 flex items-center justify-center border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-gray-400 text-gray-400 text-xs text-center ${uploadingIdx === idx ? 'opacity-50' : ''}`}>
                  {uploadingIdx === idx ? '…' : '+'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && uploadPhoto(idx, e.target.files[0])}
                    disabled={uploadingIdx === idx}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Auto-quote */}
          {device.auto_quoted_price_cad !== null && (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-lg px-4 py-3">
              <p className="text-sm text-green-800">
                <strong>Estimated offer:</strong> ${device.auto_quoted_price_cad} CAD
                <span className="text-green-600 ml-1 text-xs">(subject to inspection)</span>
              </p>
            </div>
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={() => setDevices((prev) => [...prev, { ...BLANK_DEVICE }])}
        className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700"
      >
        + Add Another Device
      </button>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-gray-900 text-white py-3 rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-50"
      >
        {loading ? 'Submitting…' : 'Submit for Quote'}
      </button>

      <p className="text-xs text-center text-gray-400">
        By submitting you agree to our terms. We'll email you a quote within 1 business day.
      </p>
    </form>
  )
}
