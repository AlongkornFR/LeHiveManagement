'use client'

import { useEffect, useOptimistic, useTransition, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Plus,
  Users,
  Utensils,
  Wine,
} from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Progress } from '@/components/ui/progress'
import { createClient } from '@/lib/supabase/client'
import type { Profile, Reservation } from '@/types'

// ─── Venue capacity (from schema seed) ───────────────────────
const CAPACITY = { interieur: 50, terrasse: 54, total: 104 }

// ─── Helpers ─────────────────────────────────────────────────
function formatDate(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function addDays(dateStr: string, n: number) {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('fr-CA')
}

function formatTime(t: string) {
  return t.slice(0, 5)
}

function getOverdueMinutes(dateStr: string, timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  const scheduled = new Date(`${dateStr}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00`)
  return Math.floor((Date.now() - scheduled.getTime()) / 60000)
}

const hasAllergyNote = (notes: string | null) =>
  !!notes && /allergi|intol[eé]r|vegani?|végétar|halal|gluten|lacto/i.test(notes)

// ─── Form state ───────────────────────────────────────────────
type FormData = {
  name: string
  covers: string
  time: string
  seating: 'interieur' | 'terrasse'
  type: 'diner' | 'drinks'
  source: 'instagram' | 'telephone' | 'walk-in'
  notes: string
}

const EMPTY_FORM: FormData = {
  name: '',
  covers: '2',
  time: '19:30',
  seating: 'interieur',
  type: 'diner',
  source: 'telephone',
  notes: '',
}

// ─── Types ────────────────────────────────────────────────────
type Props = {
  currentUserId: string
  currentProfile: Profile | null
  initialReservations: Reservation[]
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
  date: string
  today: string
}

export default function ReservationsClient({
  currentUserId,
  currentProfile,
  initialReservations,
  profiles,
  date,
  today,
}: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [, startTransition] = useTransition()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Reservation | null>(null)
  const [form, setForm] = useState<FormData>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  // ── Optimistic reservations ──
  const [reservations, updateReservations] = useOptimistic(
    initialReservations,
    (state: Reservation[], action:
      | { type: 'add'; r: Reservation }
      | { type: 'update'; r: Reservation }
      | { type: 'remove'; id: string }
    ) => {
      if (action.type === 'add') return [...state, action.r].sort((a, b) => a.time.localeCompare(b.time))
      if (action.type === 'update') return state.map((r) => r.id === action.r.id ? action.r : r)
      return state.filter((r) => r.id !== action.id)
    }
  )

  // ── Realtime ──
  useEffect(() => {
    const channel = supabase
      .channel('reservations-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => {
        router.refresh()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Date navigation ──
  function navigate(n: number) {
    const next = addDays(date, n)
    router.push(`/reservations?date=${next}`)
  }

  // ── Open form ──
  function openCreate() {
    setEditTarget(null)
    setForm(EMPTY_FORM)
    setSheetOpen(true)
  }

  function openEdit(r: Reservation) {
    setEditTarget(r)
    setForm({
      name: r.name,
      covers: String(r.covers),
      time: r.time.slice(0, 5),
      seating: r.seating,
      type: r.type,
      source: r.source,
      notes: r.notes ?? '',
    })
    setSheetOpen(true)
  }

  // ── Save (create or update) ──
  async function handleSave() {
    if (!form.name || !form.covers || !form.time) return
    setSaving(true)

    const payload = {
      name: form.name.trim(),
      covers: parseInt(form.covers),
      time: form.time + ':00',
      date,
      seating: form.seating,
      type: form.type,
      source: form.source,
      notes: form.notes.trim() || null,
    }

    if (editTarget) {
      const updated = { ...editTarget, ...payload }
      startTransition(() => updateReservations({ type: 'update', r: updated }))
      await supabase.from('reservations').update(payload).eq('id', editTarget.id)
    } else {
      const tempId = crypto.randomUUID()
      const newR: Reservation = {
        id: tempId,
        status: 'attendu',
        arrived_by: null,
        table_id: null,
        created_by: currentUserId,
        created_at: new Date().toISOString(),
        ...payload,
      }
      startTransition(() => updateReservations({ type: 'add', r: newR }))
      await supabase.from('reservations').insert({ ...payload, created_by: currentUserId })
    }

    setSaving(false)
    setSheetOpen(false)
  }

  // ── Toggle arrival ──
  async function handleArrival(r: Reservation) {
    const newStatus = r.status === 'arrive' ? 'attendu' : 'arrive'
    const updated = { ...r, status: newStatus as 'attendu' | 'arrive', arrived_by: newStatus === 'arrive' ? currentUserId : null }
    startTransition(() => updateReservations({ type: 'update', r: updated }))
    await supabase
      .from('reservations')
      .update({ status: newStatus, arrived_by: newStatus === 'arrive' ? currentUserId : null })
      .eq('id', r.id)
  }

  // ── Delete ──
  async function handleDelete(id: string) {
    startTransition(() => updateReservations({ type: 'remove', id }))
    await supabase.from('reservations').delete().eq('id', id)
    setDeleteId(null)
    setSheetOpen(false)
  }

  // ── Stats ──
  const isToday = date === today
  const totalCovers = reservations.reduce((s, r) => s + r.covers, 0)
  const arrivedCount = reservations.filter((r) => r.status === 'arrive').length
  const interiorCovers = reservations.filter((r) => r.seating === 'interieur').reduce((s, r) => s + r.covers, 0)
  const terraceCovers = reservations.filter((r) => r.seating === 'terrasse').reduce((s, r) => s + r.covers, 0)
  const dateLabel = formatDate(date)

  const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p.name]))

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-5">

        {/* ── Header ── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate(-1)}
              className="w-8 h-8 rounded-xl glass-card flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <div>
              <h1 className="text-lg font-bold capitalize leading-tight">{dateLabel}</h1>
              {isToday && (
                <span className="text-[10px] text-[var(--primary)] font-medium uppercase tracking-widest">
                  Aujourd'hui
                </span>
              )}
            </div>
            <button
              onClick={() => navigate(1)}
              className="w-8 h-8 rounded-xl glass-card flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-opacity"
            style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
          >
            <Plus size={15} />
            Ajouter
          </button>
        </div>

        {/* ── Capacity overview ── */}
        {reservations.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-card px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
                <Users size={13} />
                <span>{totalCovers} couverts</span>
                <span className="opacity-40">·</span>
                <span>{arrivedCount}/{reservations.length} arrivés</span>
              </div>
              <span className="text-xs text-[var(--muted-foreground)]">{Math.round((totalCovers / CAPACITY.total) * 100)}%</span>
            </div>
            <Progress value={(totalCovers / CAPACITY.total) * 100} className="h-1" />
            <div className="flex gap-4 text-xs text-[var(--muted-foreground)]">
              <span>Intérieur: {interiorCovers}/{CAPACITY.interieur}</span>
              <span>Terrasse: {terraceCovers}/{CAPACITY.terrasse}</span>
            </div>
          </motion.div>
        )}

        {/* ── Reservations list ── */}
        {reservations.length === 0 ? (
          <div className="glass-card px-4 py-10 text-center">
            <Utensils size={20} className="mx-auto mb-3 text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--muted-foreground)]">Aucune réservation</p>
            <button
              onClick={openCreate}
              className="mt-3 text-xs text-[var(--primary)] hover:underline"
            >
              Ajouter la première
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <AnimatePresence initial={false}>
              {reservations.map((r) => {
                const overdue = r.status === 'attendu' && isToday ? getOverdueMinutes(date, r.time) : 0
                const isLate = overdue >= 15
                const isVeryLate = overdue >= 30
                const allergy = hasAllergyNote(r.notes)
                const largeGroup = r.covers >= 6
                const arrivedBy = r.arrived_by ? profileMap[r.arrived_by] : null

                return (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <div
                      className="glass-card overflow-hidden transition-all duration-200"
                      style={
                        r.status === 'arrive'
                          ? { borderColor: 'rgba(123,163,122,0.25)' }
                          : isVeryLate
                          ? { borderColor: 'rgba(224,82,82,0.35)' }
                          : isLate
                          ? { borderColor: 'rgba(251,191,36,0.3)' }
                          : undefined
                      }
                    >
                      {/* Main row */}
                      <div className="px-4 py-3 flex items-start gap-3">
                        {/* Arrival toggle */}
                        <button
                          onClick={() => handleArrival(r)}
                          className="mt-0.5 w-5 h-5 rounded-full border-2 shrink-0 transition-all duration-200 flex items-center justify-center"
                          style={{
                            borderColor: r.status === 'arrive' ? 'var(--primary)' : 'rgba(255,240,220,0.25)',
                            background: r.status === 'arrive' ? 'var(--primary)' : 'transparent',
                          }}
                          aria-label="Marquer arrivé"
                        >
                          {r.status === 'arrive' && (
                            <div className="w-2 h-2 rounded-full bg-[var(--primary-foreground)]" />
                          )}
                        </button>

                        {/* Info */}
                        <button
                          className="flex-1 min-w-0 text-left"
                          onClick={() => openEdit(r)}
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-medium text-sm ${r.status === 'arrive' ? 'text-[var(--muted-foreground)]' : ''}`}>
                              {r.name}
                            </span>
                            {largeGroup && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.15)] text-[var(--primary)]">
                                Grand groupe
                              </span>
                            )}
                            {allergy && (
                              <Leaf size={11} className="text-emerald-400" />
                            )}
                            {isVeryLate && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(224,82,82,0.2)] text-red-400">
                                +{overdue}min
                              </span>
                            )}
                            {isLate && !isVeryLate && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(251,191,36,0.15)] text-amber-400">
                                +{overdue}min
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-xs text-[var(--muted-foreground)] font-mono">{formatTime(r.time)}</span>
                            <span className="text-xs text-[var(--muted-foreground)]">·</span>
                            <span className="text-xs font-medium text-[var(--muted-foreground)]">{r.covers} cvt</span>
                            <span className="text-xs text-[var(--muted-foreground)]">·</span>
                            <span className="text-xs text-[var(--muted-foreground)] capitalize">{r.seating === 'interieur' ? 'Intérieur' : 'Terrasse'}</span>
                            <span className="text-xs text-[var(--muted-foreground)]">·</span>
                            {r.type === 'diner' ? (
                              <Utensils size={10} className="text-[var(--muted-foreground)]" />
                            ) : (
                              <Wine size={10} className="text-[var(--muted-foreground)]" />
                            )}
                          </div>
                          {r.notes && (
                            <p className="text-xs text-[var(--muted-foreground)] mt-1 italic truncate">
                              {allergy && <AlertTriangle size={10} className="inline mr-1 text-emerald-400" />}
                              {r.notes}
                            </p>
                          )}
                          {arrivedBy && r.status === 'arrive' && (
                            <p className="text-[10px] text-[var(--primary)] mt-0.5">Arrivé • par {arrivedBy}</p>
                          )}
                        </button>

                        {/* Source badge */}
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)] shrink-0 self-start">
                          {r.source === 'instagram' ? 'Insta' : r.source === 'telephone' ? 'Tél' : 'Walk'}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* ── Sheet: Create / Edit ── */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[90dvh] overflow-y-auto"
          style={{ background: 'var(--popover)' }}
        >
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left">
              {editTarget ? 'Modifier la réservation' : 'Nouvelle réservation'}
            </SheetTitle>
          </SheetHeader>

          <div className="space-y-4 pb-6">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Nom</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Dupont"
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
              />
            </div>

            {/* Covers + Time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Couverts</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={form.covers}
                  onChange={(e) => setForm((f) => ({ ...f, covers: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Heure</label>
                <input
                  type="time"
                  value={form.time}
                  onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
              </div>
            </div>

            {/* Seating toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Placement</label>
              <div className="grid grid-cols-2 gap-2">
                {(['interieur', 'terrasse'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setForm((f) => ({ ...f, seating: s }))}
                    className="py-2 rounded-xl text-sm font-medium transition-all duration-150"
                    style={
                      form.seating === s
                        ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                        : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                    }
                  >
                    {s === 'interieur' ? 'Intérieur' : 'Terrasse'}
                  </button>
                ))}
              </div>
            </div>

            {/* Type toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Type</label>
              <div className="grid grid-cols-2 gap-2">
                {([['diner', 'Dîner'], ['drinks', 'Drinks']] as const).map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setForm((f) => ({ ...f, type: v }))}
                    className="py-2 rounded-xl text-sm font-medium transition-all duration-150 flex items-center justify-center gap-2"
                    style={
                      form.type === v
                        ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                        : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                    }
                  >
                    {v === 'diner' ? <Utensils size={13} /> : <Wine size={13} />}
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Source */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Source</label>
              <div className="grid grid-cols-3 gap-2">
                {([['instagram', 'Instagram'], ['telephone', 'Téléphone'], ['walk-in', 'Walk-in']] as const).map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setForm((f) => ({ ...f, source: v }))}
                    className="py-2 rounded-xl text-xs font-medium transition-all duration-150"
                    style={
                      form.source === v
                        ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                        : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                    }
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                Notes / Allergies
              </label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Anniversaire, allergie gluten…"
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors resize-none"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              {editTarget && (
                <button
                  onClick={() => setDeleteId(editTarget.id)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium bg-[rgba(224,82,82,0.15)] text-red-400 hover:bg-[rgba(224,82,82,0.25)] transition-colors"
                >
                  Supprimer
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !form.name}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                {saving ? 'Enregistrement…' : editTarget ? 'Modifier' : 'Ajouter'}
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* ── Delete confirm ── */}
      <AnimatePresence>
        {deleteId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center p-4 pb-8"
            style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
            onClick={() => setDeleteId(null)}
          >
            <motion.div
              initial={{ y: 40 }}
              animate={{ y: 0 }}
              exit={{ y: 40 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card p-5 w-full max-w-sm space-y-4"
            >
              <p className="text-sm font-medium text-center">Supprimer cette réservation ?</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setDeleteId(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)]"
                >
                  Annuler
                </button>
                <button
                  onClick={() => handleDelete(deleteId)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-[rgba(224,82,82,0.2)] text-red-400"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
