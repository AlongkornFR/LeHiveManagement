import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import StaffClient from './StaffClient'
import type { Profile } from '@/types'

export default async function StaffPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: currentProfile } = await supabase
    .from('profiles').select('*').eq('id', user.id).single()

  if (!currentProfile || currentProfile.role !== 'patron') redirect('/ce-soir')

  const admin = createAdminClient()

  const [{ data: profiles }, { data: { users } }] = await Promise.all([
    supabase.from('profiles').select('*').order('role').order('name'),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ])

  const now = new Date()
  const bannedIds = new Set(
    (users ?? [])
      .filter((u) => u.banned_until && new Date(u.banned_until) > now)
      .map((u) => u.id)
  )

  return (
    <StaffClient
      profiles={(profiles as Profile[]) ?? []}
      currentUserId={user.id}
      bannedIds={[...bannedIds]}
    />
  )
}
