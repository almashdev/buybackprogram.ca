import { createClient, createServiceClient } from '@/lib/supabase/server'
import { AccountSettingsForm } from '@/components/account/account-settings-form'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const serviceSupa = createServiceClient()
  const { data: client } = await serviceSupa
    .from('bbp_clients')
    .select('*')
    .eq('email', user!.email!)
    .maybeSingle()

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Account Settings</h1>
      <AccountSettingsForm email={user!.email!} client={client} />
    </div>
  )
}
