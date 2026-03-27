import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { ResaleForm } from '@/components/admin/resale-form'
import { ResaleAvailabilityToggle } from '@/components/admin/resale-availability-toggle'

export default async function EditResalePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = createServiceClient()

  const { data: item } = await supabase
    .from('bbp_resale_inventory')
    .select('*')
    .eq('id', id)
    .single()

  if (!item) notFound()

  const { data: devices } = await supabase
    .from('bbp_submission_devices')
    .select(`id, brand, model, storage_gb, condition, carrier, device_type, bbp_submissions!inner(submission_number, status)`)
    .in('bbp_submissions.status' as any, ['inspected', 'paid'])

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Edit Listing</h1>
        <ResaleAvailabilityToggle id={id} available={item.available} />
      </div>
      <ResaleForm initialData={item} buybackDevices={devices ?? []} />
    </div>
  )
}
