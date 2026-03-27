import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { SubmissionDetail } from '@/components/admin/submission-detail'

export default async function SubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = createServiceClient()

  const { data: submission } = await supabase
    .from('bbp_submissions')
    .select('*, bbp_submission_devices(*), bbp_payouts(*)')
    .eq('id', id)
    .single()

  if (!submission) notFound()

  return <SubmissionDetail submission={submission} />
}
