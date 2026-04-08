import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import DashboardClient from './DashboardClient'
import type { Message, OneOffTask, Profile, Reservation, Schedule, Task, TaskCompletion } from '@/types'

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || profile.role !== 'patron') redirect('/ce-soir')

  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })
  const todayDay = FRENCH_DAYS[new Date().getDay()]

  const [
    { data: profiles },
    { data: tasks },
    { data: oneOffTasks },
    { data: completions },
    { data: schedules },
    { data: reservations },
    { data: messages },
  ] = await Promise.all([
    supabase.from('profiles').select('id, name, role').order('name'),
    supabase.from('tasks').select('*').contains('days', [todayDay]),
    supabase.from('one_off_tasks').select('*').eq('date', today),
    supabase.from('task_completions').select('*').eq('shift_date', today),
    supabase.from('schedules').select('*').eq('date', today),
    supabase.from('reservations').select('*').eq('date', today),
    supabase.from('messages').select('*').eq('date', today),
  ])

  return (
    <DashboardClient
      today={today}
      profiles={(profiles as Pick<Profile, 'id' | 'name' | 'role'>[]) ?? []}
      tasks={(tasks as Task[]) ?? []}
      oneOffTasks={(oneOffTasks as OneOffTask[]) ?? []}
      completions={(completions as TaskCompletion[]) ?? []}
      schedules={(schedules as Schedule[]) ?? []}
      reservations={(reservations as Reservation[]) ?? []}
      messages={(messages as Message[]) ?? []}
    />
  )
}
