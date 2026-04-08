import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import PlanningClient from './PlanningClient'
import type { Profile, Schedule } from '@/types'

export type AvailabilityRequest = {
  id: string
  user_id: string
  date: string
  reason: string | null
  status: 'pending' | 'accepted' | 'refused'
  created_at: string
}

function get7Days(startDate: string): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startDate + 'T12:00:00')
    d.setDate(d.getDate() + i)
    return d.toLocaleDateString('fr-CA')
  })
}

export default async function PlanningPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })
  const days = get7Days(today)
  const lastDay = days[days.length - 1]

  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  const profile = currentProfile as Profile | null
  const isPatron = profile?.role === 'patron'

  const admin = createAdminClient()
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 })
  const now = new Date()
  const bannedIds = new Set(
    (users ?? []).filter((u) => u.banned_until && new Date(u.banned_until) > now).map((u) => u.id)
  )

  const [
    { data: schedules },
    { data: profiles },
    { data: availabilityRequests },
  ] = await Promise.all([
    supabase
      .from('schedules')
      .select('*')
      .gte('date', today)
      .lte('date', lastDay)
      .order('date', { ascending: true }),
    supabase.from('profiles').select('id, name, role').order('name', { ascending: true }),
    isPatron
      ? supabase
          .from('availability_requests')
          .select('*')
          .gte('date', today)
          .lte('date', lastDay)
          .order('created_at', { ascending: false })
      : supabase
          .from('availability_requests')
          .select('*')
          .eq('user_id', user.id)
          .gte('date', today)
          .lte('date', lastDay)
          .order('created_at', { ascending: false }),
  ])

  return (
    <PlanningClient
      currentUserId={user.id}
      currentProfile={profile}
      today={today}
      days={days}
      initialSchedules={(schedules as Schedule[]) ?? []}
      profiles={((profiles as Pick<Profile, 'id' | 'name' | 'role'>[]) ?? []).filter((p) => !bannedIds.has(p.id))}
      initialRequests={(availabilityRequests as AvailabilityRequest[]) ?? []}
    />
  )
}
