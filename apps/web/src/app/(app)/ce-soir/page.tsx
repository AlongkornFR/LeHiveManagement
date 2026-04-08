import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import CeSoirClient from './CeSoirClient'
import type { Message, OneOffTask, Reservation, Schedule, ShiftEvent, Task, TaskCompletion } from '@/types'

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export default async function CeSoirPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Today in Paris timezone
  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }) // YYYY-MM-DD
  const todayDay = FRENCH_DAYS[new Date().getDay()]

  const [
    { data: tasks },
    { data: oneOffTasks },
    { data: completions },
    { data: reservations },
    { data: messages },
    { data: events },
    { data: schedule },
  ] = await Promise.all([
    supabase
      .from('tasks')
      .select('*')
      .contains('days', [todayDay])
      .order('priority', { ascending: true }),
    supabase
      .from('one_off_tasks')
      .select('*')
      .eq('date', today)
      .order('priority', { ascending: true }),
    supabase
      .from('task_completions')
      .select('*')
      .eq('shift_date', today),
    supabase
      .from('reservations')
      .select('*')
      .eq('date', today)
      .order('time', { ascending: true }),
    supabase
      .from('messages')
      .select('*')
      .eq('date', today)
      .order('created_at', { ascending: false }),
    supabase
      .from('events')
      .select('*')
      .eq('date', today)
      .limit(1),
    supabase
      .from('schedules')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', today)
      .single(),
  ])

  return (
    <CeSoirClient
      today={today}
      todayDay={todayDay}
      tasks={(tasks as Task[]) ?? []}
      oneOffTasks={(oneOffTasks as OneOffTask[]) ?? []}
      initialCompletions={(completions as TaskCompletion[]) ?? []}
      reservations={(reservations as Reservation[]) ?? []}
      messages={(messages as Message[]) ?? []}
      events={(events as ShiftEvent[]) ?? []}
      schedule={schedule as Schedule | null}
    />
  )
}
