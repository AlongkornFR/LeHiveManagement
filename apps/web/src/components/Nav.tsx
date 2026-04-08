'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Moon,
  PackageOpen,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from './AuthProvider'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['patron'] },
  { href: '/ce-soir', label: 'Ce Soir', icon: Moon, roles: ['patron', 'responsable', 'staff'] },
  { href: '/planning', label: 'Planning', icon: CalendarDays, roles: ['patron', 'responsable', 'staff'] },
  { href: '/reservations', label: 'Résas', icon: ClipboardList, roles: ['patron', 'responsable', 'staff'] },
  { href: '/stocks', label: 'Stocks', icon: PackageOpen, roles: ['patron', 'responsable', 'staff'] },
  { href: '/debrief', label: 'Débrief', icon: ClipboardCheck, roles: ['patron', 'responsable', 'staff'] },
  { href: '/staff', label: 'Équipe', icon: Users, roles: ['patron'] },
]

const ROLE_LABELS: Record<string, string> = {
  patron: 'Patron',
  responsable: 'Responsable',
  staff: 'Staff',
}

export default function Nav() {
  const pathname = usePathname()
  const { profile, signOut } = useAuth()
  const [profileOpen, setProfileOpen] = useState(false)

  const visibleItems = NAV_ITEMS.filter(
    (item) => profile && item.roles.includes(profile.role)
  )

  if (!profile) return null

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
          background: 'rgba(11, 10, 8, 0.85)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(255, 240, 220, 0.08)',
        }}
      >
        <div className="flex items-center px-2 py-2 max-w-lg mx-auto gap-1">
          {/* Nav items */}
          <div className="flex items-center justify-around flex-1">
            {visibleItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + '/')
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-200',
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[rgba(250,250,248,0.4)] hover:text-[rgba(250,250,248,0.7)]'
                  )}
                >
                  <Icon
                    size={20}
                    strokeWidth={active ? 2 : 1.5}
                    style={active ? { filter: 'drop-shadow(0 0 6px var(--primary))' } : undefined}
                  />
                  <span className="text-[10px] font-medium tracking-wide">{label}</span>
                </Link>
              )
            })}
          </div>

          {/* Avatar button */}
          <button
            onClick={() => setProfileOpen(true)}
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold transition-opacity hover:opacity-80"
            style={{ background: 'rgba(123,163,122,0.2)', color: 'var(--primary)' }}
            aria-label="Mon profil"
          >
            {initials}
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
                background: '#141210',
                border: '1px solid rgba(255,240,220,0.08)',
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
