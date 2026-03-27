import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

async function getDashboardData() {
  const supabase = createServiceClient()

  const [
    { count: pendingQuotes },
    { count: activeSubmissions },
    { data: resaleStats },
    { data: pendingPayouts },
  ] = await Promise.all([
    supabase
      .from('bbp_submissions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'submitted'),
    supabase
      .from('bbp_submissions')
      .select('*', { count: 'exact', head: true })
      .not('status', 'in', '("paid","declined")'),
    supabase
      .from('bbp_resale_inventory')
      .select('available, price_cad'),
    supabase
      .from('bbp_submissions')
      .select('id, submission_number, client_email, status')
      .in('status', ['inspected'])
      .limit(10),
  ])

  const activeListings = resaleStats?.filter((i: any) => i.available).length ?? 0
  const soldListings = resaleStats?.filter((i: any) => !i.available).length ?? 0

  // Revenue this month
  const startOfMonth = new Date()
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)
  const { data: monthOrders } = await supabase
    .from('bbp_resale_orders')
    .select('total_cad')
    .gte('created_at', startOfMonth.toISOString())

  const monthRevenue = monthOrders?.reduce((sum: number, o: any) => sum + Number(o.total_cad), 0) ?? 0

  return { pendingQuotes, activeSubmissions, activeListings, soldListings, monthRevenue, pendingPayouts }
}

export default async function AdminDashboard() {
  const { pendingQuotes, activeSubmissions, activeListings, soldListings, monthRevenue, pendingPayouts } =
    await getDashboardData()

  const stats = [
    { label: 'Need Quote', value: pendingQuotes ?? 0, href: '/admin/submissions?status=submitted', urgent: (pendingQuotes ?? 0) > 0 },
    { label: 'Active Submissions', value: activeSubmissions ?? 0, href: '/admin/submissions' },
    { label: 'Resale Listed', value: activeListings, href: '/admin/resale' },
    { label: 'Sold Devices', value: soldListings, href: '/admin/resale' },
    { label: 'Revenue (MTD)', value: `$${monthRevenue.toFixed(0)}`, href: '/admin/orders' },
  ]

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className={`bg-white rounded-xl border p-5 hover:shadow-sm transition-shadow ${
              stat.urgent ? 'border-amber-400' : 'border-gray-200'
            }`}
          >
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.urgent ? 'text-amber-600' : 'text-gray-900'}`}>
              {stat.value}
            </p>
          </Link>
        ))}
      </div>

      {pendingPayouts && pendingPayouts.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Pending Payouts (Inspected)</h2>
          <div className="divide-y divide-gray-100">
            {pendingPayouts.map((sub: any) => (
              <Link
                key={sub.id}
                href={`/admin/submissions/${sub.id}`}
                className="flex items-center justify-between py-3 hover:text-blue-600"
              >
                <span className="text-sm font-medium">{sub.submission_number}</span>
                <span className="text-sm text-gray-500">{sub.client_email}</span>
                <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">
                  {sub.status}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
