'use client'

import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Moon,
  PackageOpen,
  Settings2,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuth } from './AuthProvider'
import { useTheme } from './ThemeProvider'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

// ─── Nav item definitions ─────────────────────────────────────

type NavItem = { href: string; label: string; icon: React.ElementType }

// Patron — mode Travail (comme le staff)
const PATRON_TRAVAIL: NavItem[] = [
  { href: '/ce-soir',     label: 'Ce Soir',  icon: Moon },
  { href: '/planning',    label: 'Planning',  icon: CalendarDays },
  { href: '/reservations',label: 'Résas',     icon: ClipboardList },
  { href: '/stocks',      label: 'Stocks',    icon: PackageOpen },
  { href: '/debriefs',    label: 'Bilans',    icon: ClipboardCheck },
]

// Patron — mode Admin (gestion)
const PATRON_ADMIN: NavItem[] = [
  { href: '/dashboard',   label: 'Dashboard', icon: LayoutDashboard },
  { href: '/planning',    label: 'Planning',  icon: CalendarDays },
  { href: '/stocks',      label: 'Stocks',    icon: PackageOpen },
  { href: '/debriefs',    label: 'Bilans',    icon: ClipboardCheck },
  { href: '/staff',       label: 'Équipe',    icon: Users },
]

// Responsable & staff
const STAFF_NAV: NavItem[] = [
  { href: '/ce-soir',     label: 'Ce Soir',  icon: Moon },
  { href: '/planning',    label: 'Planning',  icon: CalendarDays },
  { href: '/reservations',label: 'Résas',     icon: ClipboardList },
  { href: '/stocks',      label: 'Stocks',    icon: PackageOpen },
  { href: '/debrief',     label: 'Débrief',   icon: ClipboardCheck },
]

const ROLE_LABELS: Record<string, string> = {
  patron: 'Patron',
  responsable: 'Responsable',
  staff: 'Staff',
}

type PatronMode = 'travail' | 'admin'

// ─── Component ────────────────────────────────────────────────

export default function Nav() {
  const pathname = usePathname()
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [profileOpen, setProfileOpen] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [patronMode, setPatronModeState] = useState<PatronMode>('admin')
  const router = useRouter()

  // Persist patron mode in localStorage (default: admin)
  useEffect(() => {
    const stored = localStorage.getItem('patronMode') as PatronMode | null
    if (stored === 'travail' || stored === 'admin') setPatronModeState(stored)
  }, [])

  function setPatronMode(mode: PatronMode) {
    setPatronModeState(mode)
    localStorage.setItem('patronMode', mode)
    setProfileOpen(false)
    router.push(mode === 'travail' ? '/ce-soir' : '/dashboard')
  }

  // Pending availability requests badge (patron only)
  useEffect(() => {
    if (profile?.role !== 'patron') return
    const supabase = createClient()

    const fetchCount = async () => {
      const { count } = await supabase
        .from('availability_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
      setPendingCount(count ?? 0)
    }

    fetchCount()

    const channel = supabase
      .channel('availability_requests_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'availability_requests' }, fetchCount)
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [profile?.role])

  if (!profile) return null

  // Determine which nav items to show
  const visibleItems: NavItem[] =
    profile.role === 'patron'
      ? patronMode === 'travail' ? PATRON_TRAVAIL : PATRON_ADMIN
      : STAFF_NAV

  const initials = profile.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  return (
    <>
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 safe-bottom"
        style={{
          background: 'color-mix(in srgb, var(--background) 85%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid var(--border)',
        }}
      >
        <div className="flex items-center px-2 py-2 max-w-lg mx-auto gap-1">
          {/* Nav items */}
          <div className="flex items-center justify-around flex-1">
            {visibleItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + '/')
              return (
                <Link
                  key={href + label}
                  href={href}
                  className={cn(
                    'flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-200',
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  )}
                >
                  <div className="relative">
                    <Icon
                      size={20}
                      strokeWidth={active ? 2 : 1.5}
                      style={active ? { filter: 'drop-shadow(0 0 6px var(--primary))' } : undefined}
                    />
                    {href === '/planning' && pendingCount > 0 && (
                      <span
                        className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center leading-none"
                        style={{ background: '#E05252', color: '#fff' }}
                      >
                        {pendingCount > 9 ? '9+' : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium tracking-wide">{label}</span>
                </Link>
              )
            })}
          </div>

          {/* Avatar button — small mode dot for patron */}
          <button
            onClick={() => setProfileOpen(true)}
            className="relative w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold transition-opacity hover:opacity-80"
            style={{ background: 'rgba(123,163,122,0.2)', color: 'var(--primary)' }}
            aria-label="Mon profil"
          >
            {initials}
            {profile.role === 'patron' && (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 flex items-center justify-center"
                style={{
                  borderColor: 'var(--background)',
                  background: patronMode === 'travail' ? 'var(--primary)' : '#E8A24A',
                }}
              />
            )}
          </button>
        </div>
      </nav>

      {/* Profile sheet */}
      <AnimatePresence>
        {profileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50"
              style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
              onClick={() => setProfileOpen(false)}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 rounded-t-2xl p-6 pb-10 max-w-lg mx-auto"
              style={{
                background: 'var(--popover)',
                border: '1px solid var(--border)',
                borderBottom: 'none',
              }}
            >
              {/* Close */}
              <button
                onClick={() => setProfileOpen(false)}
                className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
                style={{ background: 'rgba(255,240,220,0.06)' }}
              >
                <X size={15} />
              </button>

              {/* Profile info */}
              <div className="flex items-center gap-4 mb-6">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold"
                  style={{ background: 'rgba(123,163,122,0.2)', color: 'var(--primary)' }}
                >
                  {initials}
                </div>
                <div>
                  <p className="font-semibold">{profile.name}</p>
                  <p className="text-sm text-[var(--muted-foreground)]">{profile.email}</p>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full mt-1 inline-block"
                    style={{ background: 'rgba(123,163,122,0.15)', color: 'var(--primary)' }}
                  >
                    {ROLE_LABELS[profile.role]}
                    {profile.stock_domain && ` · ${profile.stock_domain}`}
                  </span>
                </div>
              </div>

              {/* Patron mode toggle */}
              {profile.role === 'patron' && (
                <div className="mb-4">
                  <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mb-2">
                    Interface
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setPatronMode('travail')}
                      className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
                      style={
                        patronMode === 'travail'
                          ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                          : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                      }
                    >
                      <Briefcase size={14} />
                      Travail
                    </button>
                    <button
                      onClick={() => setPatronMode('admin')}
                      className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
                      style={
                        patronMode === 'admin'
                          ? { background: '#E8A24A', color: '#0B0A08' }
                          : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                      }
                    >
                      <Settings2 size={14} />
                      Admin
                    </button>
                  </div>
                </div>
              )}

              {/* Theme toggle */}
              <button
                onClick={toggleTheme}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium mb-3 transition-colors"
                style={{ background: 'rgba(255,240,220,0.06)', color: 'var(--foreground)' }}
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                {theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
              </button>

              {/* Logout */}
              <button
                onClick={() => { signOut(); setProfileOpen(false) }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-colors"
                style={{ background: 'rgba(224,82,82,0.12)', color: '#E05252' }}
              >
                <LogOut size={15} />
                Se déconnecter
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
