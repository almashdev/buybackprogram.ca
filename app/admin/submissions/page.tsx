import { createServiceClient } from '@/lib/supabase/server'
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

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; device_type?: string }>
}) {
  const { status, device_type } = await searchParams
  const supabase = createServiceClient()

  let query = supabase
    .from('bbp_submissions')
    .select('*, bbp_submission_devices(device_type, brand, model, condition)')
    .order('created_at', { ascending: false })

  if (status) query = query.eq('status', status)

  const { data: submissions } = await query

  const filtered = device_type
    ? submissions?.filter((s: any) =>
        s.bbp_submission_devices?.some((d: any) => d.device_type === device_type)
      )
    : submissions

  const statuses = ['submitted', 'quoted', 'accepted', 'declined', 'received', 'inspected', 'paid']

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Submissions</h1>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 flex-wrap">
        <Link
          href="/admin/submissions"
          className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
            !status ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-400'
          }`}
        >
          All
        </Link>
        {statuses.map((s) => (
          <Link
            key={s}
            href={`/admin/submissions?status=${s}`}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors capitalize ${
              status === s
                ? 'bg-gray-900 text-white border-gray-900'
                : 'border-gray-200 text-gray-600 hover:border-gray-400'
            }`}
          >
            {s}
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Number</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Client</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Devices</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered?.map((sub: any) => (
              <tr key={sub.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <Link href={`/admin/submissions/${sub.id}`} className="font-medium text-blue-600 hover:underline">
                    {sub.submission_number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-700">
                  <div>{sub.client_name || '—'}</div>
                  <div className="text-xs text-gray-400">{sub.client_email}</div>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {sub.bbp_submission_devices?.length ?? 0} device(s)
                  <div className="text-xs text-gray-400">
                    {sub.bbp_submission_devices?.slice(0, 2).map((d: any) => `${d.brand} ${d.model}`).join(', ')}
                    {sub.bbp_submission_devices?.length > 2 && '…'}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[sub.status] ?? 'bg-gray-100 text-gray-600'}`}>
                    {sub.status}
                  </span>
                  {sub.is_b2b && (
                    <span className="ml-1 inline-block px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700">
                      B2B
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">
                  {new Date(sub.created_at).toLocaleDateString('en-CA')}
                </td>
              </tr>
            ))}
            {!filtered?.length && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">No submissions found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
