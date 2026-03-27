import { createServiceClient } from '@/lib/supabase/server'
import { B2BToggle } from '@/components/admin/b2b-toggle'

export default async function ClientsPage() {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('bbp_clients')
    .select(`*, bbp_submissions(id, status, bbp_payouts(amount_cad))`)
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Clients</h1>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Name / Email</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Phone</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Submissions</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Total Paid Out</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">B2B</th>
              <th className="text-left px-4 py-3 text-gray-500 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {data?.map((client: any) => {
              const totalPaid = client.bbp_submissions?.reduce(
                (sum: number, s: any) =>
                  sum + (s.bbp_payouts?.reduce((ps: number, p: any) => ps + Number(p.amount_cad), 0) ?? 0),
                0
              ) ?? 0

              return (
                <tr key={client.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium">{client.name || '—'}</div>
                    <div className="text-xs text-gray-400">{client.email}</div>
                    {client.is_business && client.company_name && (
                      <div className="text-xs text-indigo-600">{client.company_name}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{client.phone || '—'}</td>
                  <td className="px-4 py-3">{client.bbp_submissions?.length ?? 0}</td>
                  <td className="px-4 py-3 font-medium">{totalPaid > 0 ? `$${totalPaid.toFixed(2)}` : '—'}</td>
                  <td className="px-4 py-3">
                    <B2BToggle clientId={client.id} isBusiness={client.is_business ?? false} />
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {new Date(client.created_at).toLocaleDateString('en-CA')}
                  </td>
                </tr>
              )
            })}
            {!data?.length && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">No clients yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
