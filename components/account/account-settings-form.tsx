'use client'

import { useState } from 'react'

export function AccountSettingsForm({ email, client }: { email: string; client: any }) {
  const [name, setName] = useState(client?.name ?? '')
  const [phone, setPhone] = useState(client?.phone ?? '')
  const [isB2b, setIsB2b] = useState(client?.is_business ?? false)
  const [company, setCompany] = useState(client?.company_name ?? '')
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    // Upsert via submissions API which handles client upsert
    await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_email: email,
        client_name: name,
        is_b2b: isB2b,
        company_name: company,
        devices: [{
          device_type: 'phone', brand: '_settings_only', model: '_settings_only',
          condition: 'good', carrier: 'unlocked',
        }],
      }),
    })
    // Actually just update the client record directly
    await fetch('/api/admin/clients', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: client?.id, name, phone, is_business: isB2b, company_name: company }),
    })
    setLoading(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input value={email} disabled className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-500" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="+1 416 000 0000" />
      </div>
      <div className="flex items-center gap-3">
        <input type="checkbox" id="b2b" checked={isB2b} onChange={(e) => setIsB2b(e.target.checked)} className="rounded" />
        <label htmlFor="b2b" className="text-sm text-gray-700">Business account</label>
      </div>
      {isB2b && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
          <input value={company} onChange={(e) => setCompany(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
      >
        {saved ? 'Saved!' : loading ? 'Saving…' : 'Save Changes'}
      </button>
    </form>
  )
}
