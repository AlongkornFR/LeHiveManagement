import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import StaffClient from './StaffClient'
import type { Profile } from '@/types'

export default async function StaffPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!currentProfile || currentProfile.role !== 'patron') {
    redirect('/ce-soir')
  }

  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .order('role', { ascending: true })
    .order('name', { ascending: true })

  return (
    <StaffClient
      profiles={(profiles as Profile[]) ?? []}
      currentUserId={user.id}
    />
  )
}
