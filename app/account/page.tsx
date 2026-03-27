import { createClient, createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

const STATUS_COLORS: Record<string, string> = {
  submitted: 'bg-blue-100 text-blue-800',
  quoted: 'bg-yellow-100 text-yellow-800',
  accepted: 'bg-green-100 text-green-800',
  declined: 'bg-red-100 text-red-800',
  received: 'bg-purple-100 text-purple-800',
  inspected: 'bg-orange-100 text-orange-800',
  paid: 'bg-gray-100 text-gray-600',
}

const STATUS_STEPS = ['submitted', 'quoted', 'accepted', 'received', 'inspected', 'paid']

export default async function AccountDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const serviceSupa = createServiceClient()
  const { data: submissions } = await serviceSupa
    .from('bbp_submissions')
    .select('*, bbp_submission_devices(*), bbp_payouts(*)')
    .eq('client_email', user!.email!)
    .order('created_at', { ascending: false })

  const active = submissions?.filter((s: any) => !['paid', 'declined'].includes(s.status)) ?? []
  const past = submissions?.filter((s: any) => ['paid', 'declined'].includes(s.status)) ?? []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">My Account</h1>
        <Link
          href="/account/submit"
          className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800"
        >
          + New Submission
        </Link>
      </div>

      {active.length > 0 && (
        <div className="mb-8">
          <h2 className="text-base font-semibold text-gray-900 mb-3">Active Submissions</h2>
          <div className="space-y-3">
            {active.map((sub: any) => (
              <Link
                key={sub.id}
                href={`/account/submissions/${sub.id}`}
                className="block bg-white rounded-xl border border-gray-200 p-5 hover:shadow-sm transition-shadow"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-medium text-gray-900">{sub.submission_number}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[sub.status]}`}>
                    {sub.status}
                  </span>
                </div>

                {/* Status timeline */}
                <div className="flex items-center gap-1 mb-3">
                  {STATUS_STEPS.map((step, i) => {
                    const currentIdx = STATUS_STEPS.indexOf(sub.status)
                    const done = i <= currentIdx
                    return (
                      <div key={step} className="flex items-center gap-1 flex-1 min-w-0">
                        <div className={`h-1.5 flex-1 rounded-full ${done ? 'bg-gray-900' : 'bg-gray-200'}`} />
                      </div>
                    )
                  })}
                </div>

                <div className="text-sm text-gray-500">
                  {sub.bbp_submission_devices?.length} device(s) ·{' '}
                  {sub.bbp_submission_devices?.map((d: any) => `${d.brand} ${d.model}`).join(', ')}
                </div>

                {sub.status === 'quoted' && (
                  <div className="mt-2 text-sm font-medium text-yellow-700 bg-yellow-50 px-3 py-1.5 rounded-lg inline-block">
                    Quote ready — click to view and respond
                  </div>
                )}

                {sub.status === 'accepted' && (
                  <div className="mt-2 text-sm text-green-700 bg-green-50 px-3 py-1.5 rounded-lg inline-block">
                    Quote accepted — please ship your device
                  </div>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {past.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-gray-900 mb-3">Past Submissions</h2>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Number</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Devices</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Payout</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {past.map((sub: any) => {
                  const totalPaid = sub.bbp_payouts?.reduce((s: number, p: any) => s + Number(p.amount_cad), 0) ?? 0
                  return (
                    <tr key={sub.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <Link href={`/account/submissions/${sub.id}`} className="font-medium text-blue-600 hover:underline">
                          {sub.submission_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{sub.bbp_submission_devices?.length ?? 0} device(s)</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs capitalize ${STATUS_COLORS[sub.status]}`}>
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium">{totalPaid > 0 ? `$${totalPaid.toFixed(2)}` : '—'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">
                        {new Date(sub.created_at).toLocaleDateString('en-CA')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!submissions?.length && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-2">No submissions yet</p>
          <Link href="/account/submit" className="text-sm text-blue-600 hover:underline">
            Submit your first device →
          </Link>
        </div>
      )}
    </div>
  )
}
