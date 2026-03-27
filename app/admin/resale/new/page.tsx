import { createServiceClient } from '@/lib/supabase/server'
import { ResaleForm } from '@/components/admin/resale-form'

export default async function NewResalePage() {
  const supabase = createServiceClient()

  // Fetch completed buyback devices not yet in resale inventory
  const { data: completedDevices } = await supabase
    .from('bbp_submission_devices')
    .select('*, bbp_submissions!inner(status, submission_number, client_email)')
    .in('bbp_submissions.status', ['inspected', 'paid'])
    .is('id', null) // placeholder — will refine after checking resale_inventory for used devices

  // Actually fetch devices from paid/inspected submissions
  const { data: devices } = await supabase
    .from('bbp_submission_devices')
    .select(`
      id, brand, model, storage_gb, condition, carrier, device_type,
      bbp_submissions!inner(submission_number, status)
    `)
    .in('bbp_submissions.status' as any, ['inspected', 'paid'])

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">New Resale Listing</h1>
      <ResaleForm buybackDevices={devices ?? []} />
    </div>
  )
}
