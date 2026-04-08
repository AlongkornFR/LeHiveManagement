'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { CalendarDays, ClipboardList, Moon, PackageOpen, Users } from 'lucide-react'
import { useAuth } from './AuthProvider'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/ce-soir', label: 'Ce Soir', icon: Moon, roles: ['patron', 'responsable', 'staff'] },
  { href: '/planning', label: 'Planning', icon: CalendarDays, roles: ['patron', 'responsable', 'staff'] },
  { href: '/reservations', label: 'Résas', icon: ClipboardList, roles: ['patron', 'responsable', 'staff'] },
  { href: '/stocks', label: 'Stocks', icon: PackageOpen, roles: ['patron', 'responsable'] },
  { href: '/staff', label: 'Équipe', icon: Users, roles: ['patron'] },
]

export default function Nav() {
  const pathname = usePathname()
  const { profile } = useAuth()

  const visibleItems = NAV_ITEMS.filter(
    (item) => profile && item.roles.includes(profile.role)
  )

  if (!profile) return null

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 safe-bottom"
      style={{
        background: 'rgba(11, 10, 8, 0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderTop: '1px solid rgba(255, 240, 220, 0.08)',
      }}
    >
      <div className="flex items-center justify-around px-2 py-2 max-w-lg mx-auto">
        {visibleItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex flex-col items-center gap-1 px-4 py-1.5 rounded-xl transition-all duration-200',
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
    </nav>
  )
}
