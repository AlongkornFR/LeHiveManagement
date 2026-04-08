'use client'

import { useState, useOptimistic, useTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { Copy, Plus, RefreshCw, ShieldOff, ShieldCheck, Users } from 'lucide-react'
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
  bannedIds: string[]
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

// ─── Copy row helper ──────────────────────────────────────────────────────────

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(value).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)]">{label}</span>
      <div className="flex items-center gap-2">
        <span className="flex-1 px-3 py-2 rounded-xl text-sm font-mono bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.08)] truncate">{value}</span>
        <button onClick={copy}
          className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
          style={{ background: copied ? 'rgba(123,163,122,0.2)' : 'rgba(255,240,220,0.06)', color: copied ? 'var(--primary)' : 'var(--muted-foreground)' }}
        ><Copy size={13} /></button>
      </div>
    </div>
  )
}

// ─── Edit sheet ───────────────────────────────────────────────────────────────

type EditSheetProps = {
  profile: Profile | null
  isBanned: boolean
  currentUserId: string
  onClose: () => void
  onSave: (updated: Profile) => void
  onDelete: (id: string) => void
  onBanChange: (id: string, banned: boolean) => void
}

function EditSheet({ profile, isBanned, currentUserId, onClose, onSave, onDelete, onBanChange }: EditSheetProps) {
  const supabase = createClient()
  const [name, setName] = useState(profile?.name ?? '')
  const [role, setRole] = useState<'patron' | 'responsable' | 'staff'>(profile?.role ?? 'staff')
  const [domain, setDomain] = useState<'boissons' | 'vins' | null>(profile?.stock_domain ?? null)
  const [mustChangePwd, setMustChangePwd] = useState(profile?.must_change_password ?? false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [banning, setBanning] = useState(false)
  const [resettingPwd, setResettingPwd] = useState(false)
  const [newPassword, setNewPassword] = useState<string | null>(null)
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
    setNewPassword(null)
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
    const res = await fetch('/api/staff/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: profile.id }),
    })
    const json = await res.json()
    setDeleting(false)
    if (!res.ok) { setError(json.error ?? 'Erreur'); return }
    onDelete(profile.id)
  }

  async function handleToggleBan() {
    if (!profile) return
    setBanning(true)
    setError(null)
    const res = await fetch('/api/staff/toggle-active', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: profile.id, ban: !isBanned }),
    })
    const json = await res.json()
    setBanning(false)
    if (!res.ok) { setError(json.error ?? 'Erreur'); return }
    onBanChange(profile.id, !isBanned)
  }

  async function handleResetPassword() {
    if (!profile) return
    setResettingPwd(true)
    setError(null)
    const res = await fetch('/api/staff/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: profile.id }),
    })
    const json = await res.json()
    setResettingPwd(false)
    if (!res.ok) { setError(json.error ?? 'Erreur'); return }
    setNewPassword(json.password)
  }

  const isSelf = profile?.id === currentUserId

  return (
    <Sheet open={!!profile} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-2xl border-[rgba(255,240,220,0.08)]" style={{ background: 'var(--popover)' }}>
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

          {/* Account actions — not on yourself */}
          {!isSelf && (
            <div className="flex flex-col gap-2">
              {/* Reset password */}
              <button type="button" onClick={handleResetPassword} disabled={resettingPwd}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-40"
                style={{ background: 'rgba(232,162,74,0.12)', color: '#E8A24A' }}
              >
                <RefreshCw size={13} className={resettingPwd ? 'animate-spin' : ''} />
                {resettingPwd ? 'Génération…' : 'Réinitialiser le mot de passe'}
              </button>

              {/* New password display */}
              {newPassword && (
                <div className="px-3 py-3 rounded-xl bg-[rgba(232,162,74,0.08)] border border-[rgba(232,162,74,0.2)] space-y-2">
                  <p className="text-[10px] uppercase tracking-widest text-amber-400">Nouveau mot de passe</p>
                  <CopyRow label="" value={newPassword} />
                  <p className="text-[10px] text-[var(--muted-foreground)]">Copiez-le et transmettez-le au membre.</p>
                </div>
              )}

              {/* Ban / Unban */}
              <button type="button" onClick={handleToggleBan} disabled={banning}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-40"
                style={isBanned
                  ? { background: 'rgba(123,163,122,0.12)', color: 'var(--primary)' }
                  : { background: 'rgba(224,82,82,0.1)', color: '#E05252' }
                }
              >
                {isBanned ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
                {banning ? '…' : isBanned ? 'Réactiver le compte' : 'Désactiver le compte'}
              </button>
            </div>
          )}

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

// ─── Create sheet ─────────────────────────────────────────────────────────────

type CreateSheetProps = {
  open: boolean
  onClose: () => void
  onCreated: (profile: Profile) => void
}

// ─── Helpers for auto-generation ─────────────────────────────────────────────

function nameToEmail(name: string): string {
  return name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // strip accents
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .join('.')
    .replace(/[^a-z0-9.]/g, '') // remove remaining special chars
    + '@lehive.staff'
}

function generatePassword(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$'
  return Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((b) => chars[b % chars.length])
    .join('')
}

function CreateSheet({ open, onClose, onCreated }: CreateSheetProps) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState(() => generatePassword())
  const [role, setRole] = useState<'patron' | 'responsable' | 'staff'>('staff')
  const [domain, setDomain] = useState<'boissons' | 'vins' | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<'email' | 'pwd' | null>(null)

  const email = name.trim() ? nameToEmail(name) : ''

  // Fresh password each time the sheet opens
  useEffect(() => {
    if (open) { setPassword(generatePassword()) }
  }, [open])

  function copy(text: string, which: 'email' | 'pwd') {
    navigator.clipboard.writeText(text).catch(() => {})
    setCopied(which)
    setTimeout(() => setCopied(null), 1500)
  }

  function reset() {
    setName(''); setRole('staff'); setDomain(null); setError(null)
    setPassword(generatePassword())
  }

  const [summary, setSummary] = useState<{ name: string; email: string; password: string } | null>(null)

  async function handleCreate() {
    if (!name.trim()) return
    setSaving(true)
    setError(null)

    const res = await fetch('/api/staff/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), email, password, role, stock_domain: domain }),
    })
    const json = await res.json()
    setSaving(false)

    if (!res.ok) { setError(json.error ?? 'Erreur inconnue'); return }

    onCreated({
      id: json.userId,
      name: name.trim(),
      email,
      role,
      stock_domain: role === 'responsable' ? domain : null,
      must_change_password: true,
      created_at: new Date().toISOString(),
    })
    setSummary({ name: name.trim(), email, password })
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) { reset(); setSummary(null); onClose() } }}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-2xl border-[rgba(255,240,220,0.08)]" style={{ background: 'var(--popover)' }}>

        {/* ── Summary view after creation ── */}
        {summary ? (
          <div className="px-4 py-6 flex flex-col gap-5">
            <div className="text-center">
              <div className="w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center text-xl font-bold" style={{ background: 'rgba(123,163,122,0.15)', color: 'var(--primary)' }}>
                {summary.name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)}
              </div>
              <h2 className="text-lg font-bold">{summary.name}</h2>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">Compte créé avec succès</p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[rgba(255,240,220,0.08)]" style={{ background: 'rgba(255,240,220,0.03)' }}>
              <div className="px-4 py-3 border-b border-[rgba(255,240,220,0.06)]">
                <CopyRow label="Email" value={summary.email} />
              </div>
              <div className="px-4 py-3">
                <CopyRow label="Mot de passe" value={summary.password} />
              </div>
            </div>

            <p className="text-[11px] text-center text-[var(--muted-foreground)] leading-relaxed">
              Prenez un screenshot ou copiez les identifiants avant de fermer.
            </p>

            <button type="button"
              onClick={() => { reset(); setSummary(null); onClose() }}
              className="w-full py-3 rounded-xl text-sm font-semibold transition-opacity"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              Fermer
            </button>
          </div>
        ) : (
        <>
        <SheetHeader className="pb-2 px-0">
          <SheetTitle className="text-base font-semibold">Créer un membre</SheetTitle>
        </SheetHeader>

        <div className="px-4 pb-8 flex flex-col gap-5">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS}>Nom complet</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jean Dupont" className={INPUT_CLASS} autoFocus />
          </div>

          {/* Auto email preview */}
          {email && (
            <div className="flex flex-col gap-1.5">
              <label className={LABEL_CLASS}>Email généré</label>
              <div className="flex items-center gap-2">
                <span className="flex-1 px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.03)] border border-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)] font-mono truncate">
                  {email}
                </span>
                <button type="button" onClick={() => copy(email, 'email')}
                  className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
                  style={{ background: copied === 'email' ? 'rgba(123,163,122,0.2)' : 'rgba(255,240,220,0.06)', color: copied === 'email' ? 'var(--primary)' : 'var(--muted-foreground)' }}
                >
                  <Copy size={13} />
                </button>
              </div>
            </div>
          )}

          {/* Auto password */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS}>Mot de passe généré</label>
            <div className="flex items-center gap-2">
              <span className="flex-1 px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.03)] border border-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)] font-mono tracking-wider truncate">
                {password}
              </span>
              <button type="button" onClick={() => copy(password, 'pwd')}
                className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
                style={{ background: copied === 'pwd' ? 'rgba(123,163,122,0.2)' : 'rgba(255,240,220,0.06)', color: copied === 'pwd' ? 'var(--primary)' : 'var(--muted-foreground)' }}
              >
                <Copy size={13} />
              </button>
            </div>
            <p className="text-[10px] text-[var(--muted-foreground)]">Copiez-le avant de créer — il ne sera plus visible ensuite.</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS}>Rôle</label>
            <RoleSelector value={role} onChange={setRole} />
          </div>

          {role === 'responsable' && (
            <div className="flex flex-col gap-1.5">
              <label className={LABEL_CLASS}>Domaine stock</label>
              <DomainSelector value={domain} onChange={setDomain} />
            </div>
          )}

          {error && <p className="text-xs text-red-400 bg-red-400/10 rounded-xl px-3 py-2">{error}</p>}

          <button
            type="button"
            onClick={handleCreate}
            disabled={saving || !name.trim()}
            className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-40 transition-opacity"
            style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
          >
            {saving ? 'Création…' : 'Créer le compte'}
          </button>
        </div>
        </>
        )}
      </SheetContent>
    </Sheet>
  )
}

// ─── Staff card ───────────────────────────────────────────────────────────────

function StaffCard({
  profile,
  isBanned,
  onClick,
}: {
  profile: Profile
  isBanned: boolean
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
          {isBanned && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-red-400/15 text-red-400 flex-shrink-0">
              Désactivé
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

export default function StaffClient({ profiles: initialProfiles, currentUserId, bannedIds: initialBannedIds }: Props) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [bannedSet, setBannedSet] = useState(() => new Set(initialBannedIds))

  const [profiles, updateProfiles] = useOptimistic(
    initialProfiles,
    (state: Profile[], action:
      | { type: 'update'; profile: Profile }
      | { type: 'delete'; id: string }
      | { type: 'add'; profile: Profile }
    ) => {
      if (action.type === 'update') return state.map((p) => p.id === action.profile.id ? action.profile : p)
      if (action.type === 'delete') return state.filter((p) => p.id !== action.id)
      return [...state, action.profile]
    }
  )

  function handleSave(updated: Profile) {
    startTransition(() => { updateProfiles({ type: 'update', profile: updated }) })
    setSelectedProfile(null)
    router.refresh()
  }

  function handleDelete(id: string) {
    startTransition(() => { updateProfiles({ type: 'delete', id }) })
    setSelectedProfile(null)
    router.refresh()
  }

  function handleCreated(profile: Profile) {
    startTransition(() => { updateProfiles({ type: 'add', profile }) })
    router.refresh()
  }

  function handleBanChange(id: string, banned: boolean) {
    setBannedSet((prev) => {
      const next = new Set(prev)
      if (banned) next.add(id); else next.delete(id)
      return next
    })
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
            onClick={() => setCreateOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
          >
            <Plus size={14} />
            Créer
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
                      isBanned={bannedSet.has(member.id)}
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
        isBanned={selectedProfile ? bannedSet.has(selectedProfile.id) : false}
        currentUserId={currentUserId}
        onClose={() => setSelectedProfile(null)}
        onSave={handleSave}
        onDelete={handleDelete}
        onBanChange={handleBanChange}
      />

      {/* Create sheet */}
      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} onCreated={handleCreated} />
    </div>
  )
}
