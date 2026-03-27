import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { QuoteActions } from '@/components/account/quote-actions'

const STATUS_STEPS = ['submitted', 'quoted', 'accepted', 'received', 'inspected', 'paid']

const STATUS_MESSAGES: Record<string, string> = {
  submitted: 'Your submission is received. We\'ll review and send you a quote within 1 business day.',
  quoted: 'We\'ve sent you a quote! Please review and accept or decline below.',
  accepted: 'Quote accepted. Please ship or drop off your device(s).',
  received: 'We\'ve received your device(s) and are inspecting them.',
  inspected: 'Inspection complete. Payment is being processed.',
  paid: 'Payment sent! Thank you for using BuyBackProgram.',
  declined: 'This quote was declined. Feel free to submit again anytime.',
}

export default async function SubmissionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const serviceSupa = createServiceClient()
  const { data: submission } = await serviceSupa
    .from('bbp_submissions')
    .select('*, bbp_submission_devices(*), bbp_payouts(*)')
    .eq('id', id)
    .single()

  if (!submission) notFound()

  // Allow access if logged in and email matches, or show read-only for guests
  const canAct = user?.email === submission.client_email

  const totalQuoted = submission.bbp_submission_devices?.reduce(
    (s: number, d: any) => s + Number(d.admin_quoted_price_cad ?? 0), 0
  ) ?? 0

  const totalPaid = submission.bbp_payouts?.reduce(
    (s: number, p: any) => s + Number(p.amount_cad), 0
  ) ?? 0

  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <a href="/account" className="text-sm text-gray-500 hover:text-gray-900">← Dashboard</a>
        <h1 className="text-2xl font-semibold text-gray-900">{submission.submission_number}</h1>
      </div>

      {/* Status banner */}
      <div className={`rounded-xl p-4 mb-6 text-sm ${
        submission.status === 'paid' ? 'bg-green-50 text-green-800 border border-green-200' :
        submission.status === 'declined' ? 'bg-red-50 text-red-800 border border-red-200' :
        submission.status === 'quoted' ? 'bg-yellow-50 text-yellow-800 border border-yellow-200' :
        'bg-blue-50 text-blue-800 border border-blue-200'
      }`}>
        {STATUS_MESSAGES[submission.status] ?? 'Processing…'}
      </div>

      {/* Progress timeline */}
      {submission.status !== 'declined' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <div className="flex items-start gap-3">
            {STATUS_STEPS.map((step, i) => {
              const currentIdx = STATUS_STEPS.indexOf(submission.status)
              const done = i < currentIdx
              const active = step === submission.status
              return (
                <div key={step} className="flex-1 text-center">
                  <div className={`w-6 h-6 rounded-full mx-auto mb-1 flex items-center justify-center text-xs font-bold ${
                    active ? 'bg-gray-900 text-white' :
                    done ? 'bg-gray-400 text-white' :
                    'bg-gray-100 text-gray-400'
                  }`}>
                    {done ? '✓' : i + 1}
                  </div>
                  <p className={`text-xs capitalize ${active ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
                    {step}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Quote actions */}
      {submission.status === 'quoted' && canAct && totalQuoted > 0 && (
        <div className="bg-white rounded-xl border border-yellow-300 p-6 mb-6">
          <h2 className="font-semibold text-gray-900 mb-2">Your Quote</h2>
          <div className="text-3xl font-bold text-gray-900 mb-1">${totalQuoted.toFixed(2)} CAD</div>
          <p className="text-sm text-gray-500 mb-4">Total for all {submission.bbp_submission_devices.length} device(s)</p>
          <QuoteActions submissionId={id} />
        </div>
      )}

      {/* Devices */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="font-semibold text-gray-900 mb-4">Devices</h2>
        <div className="space-y-4">
          {submission.bbp_submission_devices.map((d: any, i: number) => (
            <div key={d.id} className="border border-gray-100 rounded-lg p-4">
              <div className="font-medium text-gray-900 mb-2">{d.brand} {d.model}</div>
              <dl className="grid grid-cols-2 gap-1 text-sm">
                <div className="text-gray-500">Type: <span className="text-gray-900 capitalize">{d.device_type}</span></div>
                <div className="text-gray-500">Storage: <span className="text-gray-900">{d.storage_gb ? `${d.storage_gb}GB` : '—'}</span></div>
                <div className="text-gray-500">Condition: <span className="text-gray-900 capitalize">{d.condition}</span></div>
                <div className="text-gray-500">Carrier: <span className="text-gray-900 capitalize">{d.carrier || '—'}</span></div>
              </dl>
              {d.admin_quoted_price_cad && (
                <div className="mt-2 text-sm font-medium text-green-700">
                  Quoted: ${d.admin_quoted_price_cad}
                </div>
              )}
              {d.final_price_cad && (
                <div className="mt-1 text-sm font-medium text-blue-700">
                  Final: ${d.final_price_cad}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Payout */}
      {submission.bbp_payouts?.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-3">Payment</h2>
          {submission.bbp_payouts.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between text-sm">
              <span className="font-semibold text-green-700">${p.amount_cad} CAD</span>
              <span className="capitalize text-gray-500">{p.method}</span>
              <span className="text-gray-400">{p.paid_at ? new Date(p.paid_at).toLocaleDateString('en-CA') : '—'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
