import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import DebriefListClient from './DebriefListClient'

export type DebriefWithProfile = {
  id: string
  user_id: string
  date: string
  global_score: number
  service_score: number
  coordination_score: number
  ambiance_score: number
  proprete_score: number
  service_comment: string | null
  coordination_comment: string | null
  ambiance_comment: string | null
  proprete_comment: string | null
  suggestions: string | null
  created_at: string
  profiles: { name: string } | null
}

function getWeekBounds(offsetWeeks: number): { weekStart: string; weekEnd: string } {
  const now = new Date(new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }) + 'T12:00:00')
  // Monday = 1, Sunday = 0; shift so Monday is 0
  const day = now.getDay() === 0 ? 6 : now.getDay() - 1
  const monday = new Date(now)
  monday.setDate(monday.getDate() - day + offsetWeeks * 7)
  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)
  return {
    weekStart: monday.toLocaleDateString('fr-CA'),
    weekEnd: sunday.toLocaleDateString('fr-CA'),
  }
}

export default async function DebriefsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>
}) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profileData } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profileData || profileData.role === 'staff') {
    redirect('/debrief')
  }

  const params = await searchParams
  const weekOffset = parseInt(params.week ?? '0', 10) || 0

  const { weekStart, weekEnd } = getWeekBounds(weekOffset)

  const { data: debriefs } = await supabase
    .from('debriefs')
    .select('*, profiles(name)')
    .gte('date', weekStart)
    .lte('date', weekEnd)
    .order('date', { ascending: false })

  return (
    <DebriefListClient
      debriefs={(debriefs as DebriefWithProfile[]) ?? []}
      weekStart={weekStart}
      weekEnd={weekEnd}
      weekOffset={weekOffset}
    />
  )
}
