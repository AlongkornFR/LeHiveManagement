'use client'

import { useState, useOptimistic, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { ExternalLink, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { Profile } from '@/types'

// ─── Constants ────────────────────────────────────────────────────────────────

const ROLE_ORDER: Record<string, number> = { patron: 0, responsable: 1, staff: 2 }

const ROLE_LABELS: Record<string, string> = {
  patron: 'Patron',
  responsable: 'Responsable',
  staff: 'Staff',
}

const ROLE_BADGE: Record<string, string> = {
  patron: 'bg-[rgba(123,163,122,0.15)] text-[var(--primary)]',
  responsable: 'bg-[rgba(251,191,36,0.15)] text-amber-400',
  staff: 'bg-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)]',
}

const AVATAR_STYLE: Record<string, string> = {
  patron: 'bg-[rgba(123,163,122,0.2)] text-[var(--primary)]',
  responsable: 'bg-[rgba(251,191,36,0.15)] text-amber-400',
  staff: 'bg-[rgba(255,240,220,0.06)] text-[rgba(250,250,248,0.5)]',
}

const INPUT_CLASS =
  'w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors'

const LABEL_CLASS =
  'text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide'

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  profiles: Profile[]
  currentUserId: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function groupByRole(profiles: Profile[]): [string, Profile[]][] {
  const order = ['patron', 'responsable', 'staff']
  const groups: Record<string, Profile[]> = { patron: [], responsable: [], staff: [] }
  for (const p of profiles) {
    if (groups[p.role]) groups[p.role].push(p)
  }
  return order.map((role) => [role, groups[role]])
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ profile }: { profile: Profile }) {
  return (
    <div
      className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold flex-shrink-0 ${AVATAR_STYLE[profile.role]}`}
    >
      {getInitials(profile.name)}
    </div>
  )
}

// ─── Role badge ───────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_BADGE[role]}`}
    >
      {ROLE_LABELS[role] ?? role}
    </span>
  )
}

// ─── Role selector buttons ────────────────────────────────────────────────────

function RoleSelector({
  value,
  onChange,
}: {
  value: string
  onChange: (role: 'patron' | 'responsable' | 'staff') => void
}) {
  const roles: Array<'patron' | 'responsable' | 'staff'> = ['staff', 'responsable', 'patron']
  return (
    <div className="flex gap-2">
      {roles.map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => onChange(r)}
          className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${
            value === r
              ? r === 'patron'
                ? 'bg-[rgba(123,163,122,0.2)] border-[var(--primary)] text-[var(--primary)]'
                : r === 'responsable'
                ? 'bg-[rgba(251,191,36,0.15)] border-amber-400/40 text-amber-400'
                : 'bg-[rgba(255,240,220,0.08)] border-[rgba(255,240,220,0.18)] text-[rgba(250,250,248,0.8)]'
              : 'bg-[rgba(255,240,220,0.04)] border-[rgba(255,240,220,0.08)] text-[var(--muted-foreground)] hover:border-[rgba(255,240,220,0.14)]'
          }`}
        >
          {ROLE_LABELS[r]}
        </button>
      ))}
    </div>
  )
}

// ─── Domain selector buttons ──────────────────────────────────────────────────

function DomainSelector({
  value,
  onChange,
}: {
  value: 'boissons' | 'vins' | null
  onChange: (d: 'boissons' | 'vins' | null) => void
}) {
  const options: Array<{ key: 'boissons' | 'vins' | null; label: string }> = [
    { key: 'boissons', label: 'Boissons' },
    { key: 'vins', label: 'Vins' },
    { key: null, label: 'Aucun' },
  ]
  return (
    <div className="flex gap-2">
      {options.map(({ key, label }) => (
        <button
          key={String(key)}
          type="button"
          onClick={() => onChange(key)}
          className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${
            value === key
              ? 'bg-[rgba(123,163,122,0.15)] border-[var(--primary)] text-[var(--primary)]'
              : 'bg-[rgba(255,240,220,0.04)] border-[rgba(255,240,220,0.08)] text-[var(--muted-foreground)] hover:border-[rgba(255,240,220,0.14)]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ─── Edit sheet ───────────────────────────────────────────────────────────────

type EditSheetProps = {
  profile: Profile | null
  currentUserId: string
  onClose: () => void
  onSave: (updated: Profile) => void
  onDelete: (id: string) => void
}

function EditSheet({ profile, currentUserId, onClose, onSave, onDelete }: EditSheetProps) {
  const supabase = createClient()
  const [name, setName] = useState(profile?.name ?? '')
  const [role, setRole] = useState<'patron' | 'responsable' | 'staff'>(profile?.role ?? 'staff')
  const [domain, setDomain] = useState<'boissons' | 'vins' | null>(profile?.stock_domain ?? null)
  const [mustChangePwd, setMustChangePwd] = useState(profile?.must_change_password ?? false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset local state when profile changes (sheet re-opens for a different person)
  const profileId = profile?.id
  const [lastProfileId, setLastProfileId] = useState(profileId)
  if (profileId !== lastProfileId) {
    setLastProfileId(profileId)
    setName(profile?.name ?? '')
    setRole(profile?.role ?? 'staff')
    setDomain(profile?.stock_domain ?? null)
    setMustChangePwd(profile?.must_change_password ?? false)
    setConfirmDelete(false)
    setError(null)
  }

  async function handleSave() {
    if (!profile) return
    setSaving(true)
    setError(null)
    const stockDomain = role === 'responsable' ? domain : null
    const { error: err } = await supabase
      .from('profiles')
      .update({ name, role, stock_domain: stockDomain, must_change_password: mustChangePwd })
      .eq('id', profile.id)
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    onSave({ ...profile, name, role, stock_domain: stockDomain, must_change_password: mustChangePwd })
  }

  async function handleDelete() {
    if (!profile) return
    setDeleting(true)
    setError(null)
    const { error: err } = await supabase.from('profiles').delete().eq('id', profile.id)
    setDeleting(false)
    if (err) {
      setError(err.message)
      return
    }
    onDelete(profile.id)
  }

  const isSelf = profile?.id === currentUserId

  return (
    <Sheet open={!!profile} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-2xl bg-[#141210] border-[rgba(255,240,220,0.08)]">
        <SheetHeader className="pb-2">
          <SheetTitle className="text-base font-semibold text-[rgba(250,250,248,0.9)]">
            Modifier le profil
          </SheetTitle>
        </SheetHeader>

        <div className="px-4 pb-6 flex flex-col gap-5">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS}>Nom</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
              placeholder="Nom complet"
            />
          </div>

          {/* Role */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS}>Rôle</label>
            <RoleSelector value={role} onChange={setRole} />
          </div>

          {/* Stock domain — only for responsable */}
          {role === 'responsable' && (
            <div className="flex flex-col gap-1.5">
              <label className={LABEL_CLASS}>Domaine stock</label>
              <DomainSelector value={domain} onChange={setDomain} />
            </div>
          )}

          {/* Must change password toggle */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-[rgba(250,250,248,0.8)]">Doit changer le mot de passe</p>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                Affiche un avertissement à la prochaine connexion
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMustChangePwd((v) => !v)}
              className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
                mustChangePwd ? 'bg-amber-400/70' : 'bg-[rgba(255,240,220,0.1)]'
              }`}
              aria-label="Toggle must change password"
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  mustChangePwd ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Error */}
          {error && (
            <p className="text-xs text-red-400 bg-red-400/10 rounded-xl px-3 py-2">{error}</p>
          )}

          {/* Save button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !name.trim()}
            className="w-full py-3 rounded-xl text-sm font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>

          {/* Delete — not allowed on yourself */}
          {!isSelf && (
            <div className="flex flex-col gap-2">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2.5 rounded-xl text-sm font-medium text-red-400 border border-red-400/20 hover:bg-red-400/10 transition-colors"
                >
                  Supprimer le membre
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-center text-[var(--muted-foreground)]">
                    Cette action est irréversible.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 py-2.5 rounded-xl text-sm border border-[rgba(255,240,220,0.08)] text-[var(--muted-foreground)] hover:border-[rgba(255,240,220,0.14)] transition-colors"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-500/90 text-white hover:bg-red-500 disabled:opacity-40 transition-colors"
                    >
                      {deleting ? 'Suppression…' : 'Confirmer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── Invite sheet ─────────────────────────────────────────────────────────────

function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const supabaseDashboardUrl = 'https://supabase.com/dashboard/project/_/auth/users'

  function copyLink() {
    navigator.clipboard.writeText(supabaseDashboardUrl).catch(() => {})
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent side="bottom" className="rounded-t-2xl bg-[#141210] border-[rgba(255,240,220,0.08)]">
        <SheetHeader className="pb-2">
          <SheetTitle className="text-base font-semibold text-[rgba(250,250,248,0.9)]">
            Inviter un membre
          </SheetTitle>
        </SheetHeader>

        <div className="px-4 pb-8 flex flex-col gap-4">
          <div className="glass-card p-4 rounded-xl">
            <p className="text-sm text-[rgba(250,250,248,0.7)] leading-relaxed">
              Pour inviter un membre, utilisez le dashboard Supabase&nbsp;→{' '}
              <span className="text-[var(--primary)] font-medium">Authentication → Users</span>, puis revenez ici pour configurer son profil.
            </p>
          </div>

          <a
            href={supabaseDashboardUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium bg-[rgba(123,163,122,0.15)] text-[var(--primary)] border border-[rgba(123,163,122,0.2)] hover:bg-[rgba(123,163,122,0.22)] transition-colors"
          >
            Ouvrir le dashboard Supabase
            <ExternalLink size={14} />
          </a>

          <button
            type="button"
            onClick={copyLink}
            className="w-full py-2.5 rounded-xl text-sm border border-[rgba(255,240,220,0.08)] text-[var(--muted-foreground)] hover:border-[rgba(255,240,220,0.14)] transition-colors"
          >
            Copier le lien
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── Staff card ───────────────────────────────────────────────────────────────

function StaffCard({
  profile,
  onClick,
}: {
  profile: Profile
  onClick: () => void
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      className="glass-card glass-card-hover w-full flex items-center gap-3 p-3.5 text-left"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      layout
    >
      <Avatar profile={profile} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-[rgba(250,250,248,0.9)] truncate">{profile.name}</p>
          {profile.must_change_password && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-400/15 text-amber-400 flex-shrink-0">
              Doit changer MDP
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">{profile.email}</p>
        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
          <RoleBadge role={profile.role} />
          {profile.role === 'responsable' && profile.stock_domain && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[rgba(90,142,201,0.15)] text-[#5A8EC9]">
              {profile.stock_domain === 'boissons' ? 'Boissons' : 'Vins'}
            </span>
          )}
        </div>
      </div>

      <svg
        className="w-4 h-4 text-[rgba(250,250,248,0.2)] flex-shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
      </svg>
    </motion.button>
  )
}

// ─── Main client component ────────────────────────────────────────────────────

export default function StaffClient({ profiles: initialProfiles, currentUserId }: Props) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)

  const [profiles, updateProfiles] = useOptimistic(
    initialProfiles,
    (state: Profile[], action: { type: 'update'; profile: Profile } | { type: 'delete'; id: string }) => {
      if (action.type === 'update') {
        return state.map((p) => (p.id === action.profile.id ? action.profile : p))
      }
      return state.filter((p) => p.id !== action.id)
    }
  )

  function handleSave(updated: Profile) {
    startTransition(() => {
      updateProfiles({ type: 'update', profile: updated })
    })
    setSelectedProfile(null)
    router.refresh()
  }

  function handleDelete(id: string) {
    startTransition(() => {
      updateProfiles({ type: 'delete', id })
    })
    setSelectedProfile(null)
    router.refresh()
  }

  const grouped = groupByRole(profiles)
  const totalCount = profiles.length

  return (
    <div className="min-h-dvh relative">
      {/* Ambient orb */}
      <div className="ambient-orb" />

      <div className="relative z-10 px-4 pt-12 pb-6 max-w-lg mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <Users size={22} className="text-[var(--primary)]" />
            <h1 className="text-xl font-semibold text-[rgba(250,250,248,0.95)]">Équipe</h1>
            <span className="text-sm text-[var(--muted-foreground)]">({totalCount})</span>
          </div>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium bg-[rgba(123,163,122,0.15)] text-[var(--primary)] border border-[rgba(123,163,122,0.2)] hover:bg-[rgba(123,163,122,0.22)] transition-colors"
          >
            + Inviter
          </button>
        </div>

        {/* Grouped list */}
        <div className="flex flex-col gap-6">
          {grouped.map(([role, members]) => {
            if (members.length === 0) return null
            return (
              <section key={role}>
                <h2 className="text-xs font-semibold text-[var(--muted-foreground)] uppercase tracking-widest mb-2.5 px-0.5">
                  {ROLE_LABELS[role]}s
                </h2>
                <div className="flex flex-col gap-2">
                  {members.map((member) => (
                    <StaffCard
                      key={member.id}
                      profile={member}
                      onClick={() => setSelectedProfile(member)}
                    />
                  ))}
                </div>
              </section>
            )
          })}

          {profiles.length === 0 && (
            <div className="glass-card p-8 text-center">
              <p className="text-[var(--muted-foreground)] text-sm">Aucun membre dans l'équipe.</p>
            </div>
          )}
        </div>
      </div>

      {/* Edit sheet */}
      <EditSheet
        profile={selectedProfile}
        currentUserId={currentUserId}
        onClose={() => setSelectedProfile(null)}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      {/* Invite sheet */}
      <InviteSheet open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  )
}
