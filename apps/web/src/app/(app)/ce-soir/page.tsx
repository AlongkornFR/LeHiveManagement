import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import CeSoirClient from './CeSoirClient'
import type { Message, OneOffTask, Profile, Reservation, Schedule, ShiftEvent, Task, TaskCompletion } from '@/types'

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export default async function CeSoirPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })
  const todayDay = FRENCH_DAYS[new Date().getDay()]

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const isPatron = profile?.role === 'patron'

  const [
    { data: tasks },
    { data: oneOffTasks },
    { data: completions },
    { data: reservations },
    { data: messages },
    { data: events },
    { data: schedule },
    { data: allTasks },
    { data: allOneOffTasks },
    { data: profiles },
  ] = await Promise.all([
    supabase.from('tasks').select('*').contains('days', [todayDay]).order('priority'),
    supabase.from('one_off_tasks').select('*').eq('date', today).order('priority'),
    supabase.from('task_completions').select('*').eq('shift_date', today),
    supabase.from('reservations').select('*').eq('date', today).order('time'),
    supabase.from('messages').select('*').eq('date', today).order('created_at', { ascending: false }),
    supabase.from('events').select('*').eq('date', today).limit(1),
    supabase.from('schedules').select('*').eq('user_id', user.id).eq('date', today).single(),
    // Admin mode: all recurring tasks (no day filter)
    isPatron ? supabase.from('tasks').select('*').order('moment').order('priority') : Promise.resolve({ data: [] }),
    // Admin mode: upcoming one-off tasks
    isPatron ? supabase.from('one_off_tasks').select('*').gte('date', today).order('date').order('priority') : Promise.resolve({ data: [] }),
    // Admin mode: all profiles for assignment
    isPatron ? supabase.from('profiles').select('id, name, role').order('name') : Promise.resolve({ data: [] }),
  ])

  // Filter tasks by assignment: show if unassigned (everyone) OR assigned to this user
  // Patrons in staff mode see all tasks
  const visibleTasks = ((tasks as Task[]) ?? []).filter(
    (t) => isPatron || t.assigned_to.length === 0 || t.assigned_to.includes(user.id)
  )
  const visibleOneOffTasks = ((oneOffTasks as OneOffTask[]) ?? []).filter(
    (t) => isPatron || t.assigned_to.length === 0 || t.assigned_to.includes(user.id)
  )

  return (
    <CeSoirClient
      today={today}
      todayDay={todayDay}
      isPatron={isPatron}
      tasks={visibleTasks}
      oneOffTasks={visibleOneOffTasks}
      initialCompletions={(completions as TaskCompletion[]) ?? []}
      reservations={(reservations as Reservation[]) ?? []}
      messages={(messages as Message[]) ?? []}
      events={(events as ShiftEvent[]) ?? []}
      schedule={schedule as Schedule | null}
      allTasks={(allTasks as Task[]) ?? []}
      allOneOffTasks={(allOneOffTasks as OneOffTask[]) ?? []}
      profiles={(profiles as Pick<Profile, 'id' | 'name' | 'role'>[]) ?? []}
    />
  )
}
