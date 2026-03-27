'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const STATUS_FLOW = ['submitted', 'quoted', 'accepted', 'received', 'inspected', 'paid']

const STATUS_COLORS: Record<string, string> = {
  submitted: 'bg-blue-100 text-blue-800',
  quoted: 'bg-yellow-100 text-yellow-800',
  accepted: 'bg-green-100 text-green-800',
  declined: 'bg-red-100 text-red-800',
  received: 'bg-purple-100 text-purple-800',
  inspected: 'bg-orange-100 text-orange-800',
  paid: 'bg-gray-100 text-gray-600',
}

export function SubmissionDetail({ submission }: { submission: any }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState(submission.notes ?? '')
  const [devicePrices, setDevicePrices] = useState<Record<string, string>>(
    Object.fromEntries(
      submission.bbp_submission_devices.map((d: any) => [
        d.id,
        String(d.admin_quoted_price_cad ?? d.auto_quoted_price_cad ?? ''),
      ])
    )
  )
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutMethod, setPayoutMethod] = useState('interac')
  const [payoutNotes, setPayoutNotes] = useState('')

  async function updateStatus(newStatus: string) {
    setLoading(true)
    await fetch(`/api/admin/submissions/${submission.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    })
    setLoading(false)
    router.refresh()
  }

  async function saveNotes() {
    setLoading(true)
    await fetch(`/api/admin/submissions/${submission.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    })
    setLoading(false)
  }

  async function sendQuote() {
    setLoading(true)
    const devices = submission.bbp_submission_devices.map((d: any) => ({
      device_id: d.id,
      admin_quoted_price_cad: parseFloat(devicePrices[d.id]) || 0,
    }))
    await fetch(`/api/admin/submissions/${submission.id}/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ devices }),
    })
    setLoading(false)
    router.refresh()
  }

  async function recordPayout() {
    setLoading(true)
    await fetch(`/api/admin/submissions/${submission.id}/payout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount_cad: parseFloat(payoutAmount),
        method: payoutMethod,
        notes: payoutNotes,
      }),
    })
    setLoading(false)
    router.refresh()
  }

  const nextStatus = STATUS_FLOW[STATUS_FLOW.indexOf(submission.status) + 1]

  return (
    <div className="max-w-4xl">
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => router.back()} className="text-sm text-gray-500 hover:text-gray-900">← Back</button>
        <h1 className="text-2xl font-semibold text-gray-900">{submission.submission_number}</h1>
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[submission.status]}`}>
          {submission.status}
        </span>
        {submission.is_b2b && (
          <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700">B2B</span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Client info */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Client</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex gap-3"><dt className="text-gray-500 w-28">Name</dt><dd>{submission.client_name || '—'}</dd></div>
              <div className="flex gap-3"><dt className="text-gray-500 w-28">Email</dt><dd>{submission.client_email}</dd></div>
              {submission.is_b2b && (
                <div className="flex gap-3"><dt className="text-gray-500 w-28">Company</dt><dd>{submission.company_name || '—'}</dd></div>
              )}
              <div className="flex gap-3"><dt className="text-gray-500 w-28">Submitted</dt><dd>{new Date(submission.created_at).toLocaleString('en-CA')}</dd></div>
            </dl>
          </div>

          {/* Devices */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Devices</h2>
            <div className="space-y-6">
              {submission.bbp_submission_devices.map((device: any, i: number) => (
                <div key={device.id} className="border border-gray-100 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-medium text-gray-900">Device {i + 1}: {device.brand} {device.model}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm mb-3">
                    <div><dt className="text-gray-500">Type</dt><dd className="capitalize">{device.device_type}</dd></div>
                    <div><dt className="text-gray-500">Storage</dt><dd>{device.storage_gb ? `${device.storage_gb}GB` : '—'}</dd></div>
                    <div><dt className="text-gray-500">Condition</dt><dd className="capitalize">{device.condition}</dd></div>
                    <div><dt className="text-gray-500">Carrier</dt><dd className="capitalize">{device.carrier || '—'}</dd></div>
                    {device.imei && <div className="col-span-2"><dt className="text-gray-500">IMEI</dt><dd>{device.imei}</dd></div>}
                  </dl>
                  {device.photo_urls?.length > 0 && (
                    <div className="flex gap-2 mb-3 flex-wrap">
                      {device.photo_urls.map((url: string, j: number) => (
                        <a key={j} href={url} target="_blank" rel="noopener noreferrer">
                          <img src={url} alt={`Photo ${j + 1}`} className="w-20 h-20 object-cover rounded-lg border border-gray-200" />
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-gray-500">
                      Auto-quote: <strong className="text-gray-900">{device.auto_quoted_price_cad ? `$${device.auto_quoted_price_cad}` : '—'}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="text-gray-500">Admin quote:</label>
                      <input
                        type="number"
                        value={devicePrices[device.id]}
                        onChange={(e) => setDevicePrices((prev) => ({ ...prev, [device.id]: e.target.value }))}
                        className="w-24 px-2 py-1 border border-gray-300 rounded text-sm"
                        placeholder="$0.00"
                      />
                    </div>
                    {device.admin_quoted_price_cad && (
                      <span className="text-green-700 font-medium">Quoted: ${device.admin_quoted_price_cad}</span>
                    )}
                    {device.final_price_cad && (
                      <span className="text-blue-700 font-medium">Final: ${device.final_price_cad}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Payouts */}
          {submission.bbp_payouts?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Payouts</h2>
              {submission.bbp_payouts.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between text-sm py-2 border-b border-gray-50 last:border-0">
                  <span className="font-medium">${p.amount_cad}</span>
                  <span className="capitalize text-gray-500">{p.method}</span>
                  <span className="text-gray-400">{p.paid_at ? new Date(p.paid_at).toLocaleDateString('en-CA') : '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column — actions */}
        <div className="space-y-6">
          {/* Status */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Status</h2>
            <div className="space-y-2 mb-4">
              {STATUS_FLOW.map((s, i) => {
                const currentIdx = STATUS_FLOW.indexOf(submission.status)
                const done = i < currentIdx
                const active = s === submission.status
                return (
                  <div key={s} className={`flex items-center gap-2 text-sm ${active ? 'text-gray-900 font-medium' : done ? 'text-gray-400 line-through' : 'text-gray-400'}`}>
                    <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs ${active ? 'border-gray-900 bg-gray-900 text-white' : done ? 'border-gray-300 bg-gray-200' : 'border-gray-200'}`}>
                      {done ? '✓' : i + 1}
                    </span>
                    <span className="capitalize">{s}</span>
                  </div>
                )
              })}
              {submission.status === 'declined' && (
                <div className="flex items-center gap-2 text-sm text-red-500 font-medium">
                  <span className="w-5 h-5 rounded-full border border-red-400 bg-red-100 flex items-center justify-center text-xs">✕</span>
                  Declined
                </div>
              )}
            </div>

            {submission.status === 'submitted' && (
              <button
                onClick={sendQuote}
                disabled={loading}
                className="w-full bg-yellow-500 text-white py-2 rounded-lg text-sm font-medium hover:bg-yellow-600 disabled:opacity-50"
              >
                Send Quote
              </button>
            )}

            {nextStatus && !['paid', 'declined'].includes(submission.status) && submission.status !== 'submitted' && (
              <button
                onClick={() => updateStatus(nextStatus)}
                disabled={loading}
                className="w-full bg-gray-900 text-white py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50 capitalize"
              >
                Mark as {nextStatus}
              </button>
            )}

            {submission.status === 'submitted' && (
              <button
                onClick={() => updateStatus('declined')}
                disabled={loading}
                className="w-full mt-2 border border-red-300 text-red-600 py-2 rounded-lg text-sm font-medium hover:bg-red-50 disabled:opacity-50"
              >
                Decline
              </button>
            )}
          </div>

          {/* Record payout */}
          {submission.status === 'inspected' && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Record Payout</h2>
              <div className="space-y-3">
                <input
                  type="number"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="Amount (CAD)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="interac">Interac</option>
                  <option value="crypto">Crypto</option>
                  <option value="cheque">Cheque</option>
                </select>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
                <button
                  onClick={recordPayout}
                  disabled={loading || !payoutAmount}
                  className="w-full bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                >
                  Record Payout
                </button>
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-3">Notes</h2>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none"
              placeholder="Internal notes…"
            />
            <button
              onClick={saveNotes}
              disabled={loading}
              className="mt-2 w-full bg-gray-100 text-gray-700 py-2 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50"
            >
              Save Notes
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
