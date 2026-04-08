import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(req: NextRequest) {
  // Verify caller is a patron
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'patron') return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

  const { name, email, password, role, stock_domain } = await req.json()
  if (!name?.trim() || !email?.trim() || !password?.trim()) {
    return NextResponse.json({ error: 'Champs obligatoires manquants' }, { status: 400 })
  }

  const admin = createAdminClient()

  // Create auth user — trigger will auto-create the profile row
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: email.trim(),
    password: password.trim(),
    email_confirm: true,
    user_metadata: { name: name.trim(), role: role ?? 'staff' },
  })

  if (createError) {
    return NextResponse.json({ error: createError.message }, { status: 400 })
  }

  // Update profile with extra fields (stock_domain, must_change_password already defaults to true)
  if (created.user) {
    await admin.from('profiles').update({
      stock_domain: role === 'responsable' ? (stock_domain ?? null) : null,
    }).eq('id', created.user.id)
  }

  return NextResponse.json({ success: true, userId: created.user?.id })
}
