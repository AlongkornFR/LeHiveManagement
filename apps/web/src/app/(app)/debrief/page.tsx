import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import DebriefClient from './DebriefClient'

export type Debrief = {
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
}

export default async function DebriefPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role === 'patron') redirect('/debriefs')

  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })

  const { data: existing } = await supabase
    .from('debriefs')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', today)
    .single()

  return (
    <DebriefClient
      today={today}
      userId={user.id}
      existingDebrief={(existing as Debrief | null) ?? null}
    />
  )
}
