import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import StocksClient from './StocksClient'
import type { Profile } from '@/types'

export type StockProduct = {
  id: string
  name: string
  category: string
  domain: 'boissons' | 'vins'
  unit: string
  current_stock: number
  min_stock: number
  sort_order: number | null
  bottle_size: string | null
  cost_price: number | null
  supplier: string | null
}

export type StockAlert = {
  id: string
  product_id: string
  message: string
  created_by: string
  acknowledged: boolean
  created_at: string
  profiles: { name: string } | null
}

export default async function StocksPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [
    { data: profileData },
    { data: products },
    { data: alerts },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('stock_products').select('*').order('sort_order').order('name'),
    supabase.from('stock_alerts').select('*, profiles(name)').eq('acknowledged', false),
  ])

  return (
    <StocksClient
      products={(products as StockProduct[]) ?? []}
      alerts={(alerts as StockAlert[]) ?? []}
      currentUserId={user.id}
      currentProfile={profileData as Profile | null}
    />
  )
}
