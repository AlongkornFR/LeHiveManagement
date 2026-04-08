import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AdminView from '@/app/(app)/ce-soir/AdminView'
import type { OneOffTask, Profile, Task } from '@/types'

export default async function TachesPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'patron') redirect('/ce-soir')

  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })

  const [{ data: tasks }, { data: oneOffTasks }, { data: profiles }] = await Promise.all([
    supabase.from('tasks').select('*').order('moment').order('priority'),
    supabase.from('one_off_tasks').select('*').gte('date', today).order('date').order('priority'),
    supabase.from('profiles').select('id, name, role').order('name'),
  ])

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tâches</h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-0.5">Gestion des tâches récurrentes et ponctuelles</p>
        </div>
        <AdminView
          today={today}
          allTasks={(tasks as Task[]) ?? []}
          allOneOffTasks={(oneOffTasks as OneOffTask[]) ?? []}
          profiles={(profiles as Pick<Profile, 'id' | 'name' | 'role'>[]) ?? []}
          currentUserId={user.id}
        />
      </div>
    </div>
  )
}
