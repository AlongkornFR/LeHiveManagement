import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || profile.role !== 'patron') redirect('/ce-soir')

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">Vue d'ensemble — patron</p>
      </div>
    </div>
  )
}
