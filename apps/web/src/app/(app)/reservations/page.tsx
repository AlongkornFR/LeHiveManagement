import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ReservationsClient from './ReservationsClient'
import type { Profile, Reservation } from '@/types'

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { date: dateParam } = await searchParams
  const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })
  const date = dateParam ?? today

  const [
    { data: profile },
    { data: reservations },
    { data: profiles },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('reservations')
      .select('*')
      .eq('date', date)
      .order('time', { ascending: true }),
    supabase.from('profiles').select('id, name, role'),
  ])

  return (
    <ReservationsClient
      currentUserId={user.id}
      currentProfile={profile as Profile}
      initialReservations={(reservations as Reservation[]) ?? []}
      profiles={(profiles as Pick<Profile, 'id' | 'name' | 'role'>[]) ?? []}
      date={date}
      today={today}
    />
  )
}
