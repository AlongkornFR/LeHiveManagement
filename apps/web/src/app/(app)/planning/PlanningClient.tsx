'use client'

import { useEffect, useState, useOptimistic, useTransition } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Calendar, Plus, Trash2, Check, X } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { createClient } from '@/lib/supabase/client'
import type { Profile, Schedule } from '@/types'
import type { AvailabilityRequest } from './page'

// ─── Helpers ──────────────────────────────────────────────────
function formatTime(t: string) {
  return t.slice(0, 5)
}

function formatDayLabel(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function getInitial(name: string) {
  return name.charAt(0).toUpperCase()
}

// ─── Types ────────────────────────────────────────────────────
type Props = {
  currentUserId: string
  currentProfile: Profile | null
  today: string
  days: string[]
  initialSchedules: Schedule[]
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
  initialRequests: AvailabilityRequest[]
}

type AddSheetState = {
  open: boolean
  staffId: string
  date: string
  startTime: string
  endTime: string
}

type UnavailSheetState = {
  open: boolean
  date: string
  reason: string
}

// ─── Status badge ─────────────────────────────────────────────
function StatusBadge({ status }: { status: AvailabilityRequest['status'] }) {
  const config = {
    pending: { label: 'En attente', className: 'bg-[rgba(251,191,36,0.15)] text-amber-400' },
    accepted: { label: 'Accepté', className: 'bg-[rgba(123,163,122,0.2)] text-[var(--primary)]' },
    refused: { label: 'Refusé', className: 'bg-[rgba(224,82,82,0.15)] text-red-400' },
  }
  const { label, className } = config[status]
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${className}`}>
      {label}
    </span>
  )
}

// ─── Avatar circle ────────────────────────────────────────────
function Avatar({ name }: { name: string }) {
  return (
    <div className="w-7 h-7 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] flex items-center justify-center text-xs font-bold shrink-0">
      {getInitial(name)}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────
export default function PlanningClient({
  currentUserId,
  currentProfile,
  today,
  days,
  initialSchedules,
  profiles,
  initialRequests,
}: Props) {
  const supabase = createClient()
  const [, startTransition] = useTransition()

  const isPatron = currentProfile?.role === 'patron'
  const isStaff = currentProfile?.role === 'staff' || currentProfile?.role === 'responsable'

  // ── Real state — updated live by Supabase Realtime ──
  const [schedulesBase, setSchedulesBase] = useState<Schedule[]>(initialSchedules)
  const [requestsBase, setRequestsBase] = useState<AvailabilityRequest[]>(initialRequests)

  // ── Optimistic layers ──
  const [schedules, updateSchedules] = useOptimistic(
    schedulesBase,
    (
      state: Schedule[],
      action:
        | { type: 'add'; schedule: Schedule }
        | { type: 'remove'; id: string }
    ) => {
      if (action.type === 'add') return [...state, action.schedule]
      return state.filter((s) => s.id !== action.id)
    }
  )

  const [requests, updateRequests] = useOptimistic(
    requestsBase,
    (
      state: AvailabilityRequest[],
      action:
        | { type: 'add'; request: AvailabilityRequest }
        | { type: 'update'; id: string; status: AvailabilityRequest['status'] }
    ) => {
      if (action.type === 'add') return [action.request, ...state]
      return state.map((r) =>
        r.id === action.id ? { ...r, status: action.status } : r
      )
    }
  )

  // ── Realtime subscriptions ──
  useEffect(() => {
    const channel = supabase
      .channel('planning-realtime')

      // ── schedules ──
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'schedules' }, (payload) => {
        const s = payload.new as Schedule
        if (!days.includes(s.date)) return
        setSchedulesBase((prev) => prev.some((x) => x.id === s.id) ? prev : [...prev, s])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'schedules' }, (payload) => {
        const old = payload.old as { id: string }
        setSchedulesBase((prev) => prev.filter((s) => s.id !== old.id))
      })

      // ── availability_requests ──
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'availability_requests' }, (payload) => {
        const r = payload.new as AvailabilityRequest
        setRequestsBase((prev) => prev.some((x) => x.id === r.id) ? prev : [r, ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'availability_requests' }, (payload) => {
        const r = payload.new as AvailabilityRequest
        setRequestsBase((prev) => prev.map((x) => x.id === r.id ? r : x))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'availability_requests' }, (payload) => {
        const old = payload.old as { id: string }
        setRequestsBase((prev) => prev.filter((r) => r.id !== old.id))
      })

      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Add schedule sheet ──
  const [addSheet, setAddSheet] = useState<AddSheetState>({
    open: false,
    staffId: profiles[0]?.id ?? '',
    date: today,
    startTime: '18:00',
    endTime: '01:00',
  })
  const [addSaving, setAddSaving] = useState(false)

  // ── Unavailability sheet ──
  const [unavailSheet, setUnavailSheet] = useState<UnavailSheetState>({
    open: false,
    date: today,
    reason: '',
  })
  const [unavailSaving, setUnavailSaving] = useState(false)

  // ── Profile lookup map ──
  const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p.name]))

  // ── Get schedules for a given date ──
  function schedulesForDay(date: string) {
    if (isPatron) {
      return schedules.filter((s) => s.date === date)
    }
    return schedules.filter((s) => s.date === date && s.user_id === currentUserId)
  }

  // ── Get requests for a given date / user ──
  function requestForDay(date: string): AvailabilityRequest | undefined {
    return requests.find((r) => r.date === date && r.user_id === currentUserId)
  }

  // ── Add schedule ──
  async function handleAddSchedule() {
    if (!addSheet.staffId || !addSheet.date) return
    setAddSaving(true)

    const tempId = crypto.randomUUID()
    const newSchedule: Schedule = {
      id: tempId,
      user_id: addSheet.staffId,
      date: addSheet.date,
      start_time: addSheet.startTime + ':00',
      end_time: addSheet.endTime + ':00',
      created_by: currentUserId,
      created_at: new Date().toISOString(),
    }

    startTransition(() => updateSchedules({ type: 'add', schedule: newSchedule }))

    await supabase.from('schedules').insert({
      user_id: addSheet.staffId,
      date: addSheet.date,
      start_time: addSheet.startTime + ':00',
      end_time: addSheet.endTime + ':00',
      created_by: currentUserId,
    })

    setAddSaving(false)
    setAddSheet((s) => ({ ...s, open: false }))
  }

  // ── Delete schedule ──
  async function handleDeleteSchedule(scheduleId: string) {
    startTransition(() => updateSchedules({ type: 'remove', id: scheduleId }))
    await supabase.from('schedules').delete().eq('id', scheduleId)
  }

  // ── Add availability request ──
  async function handleAddRequest() {
    if (!unavailSheet.date) return
    setUnavailSaving(true)

    const tempId = crypto.randomUUID()
    const newRequest: AvailabilityRequest = {
      id: tempId,
      user_id: currentUserId,
      date: unavailSheet.date,
      reason: unavailSheet.reason.trim() || null,
      status: 'pending',
      created_at: new Date().toISOString(),
    }

    startTransition(() => updateRequests({ type: 'add', request: newRequest }))

    await supabase.from('availability_requests').insert({
      user_id: currentUserId,
      date: unavailSheet.date,
      reason: unavailSheet.reason.trim() || null,
    })

    setUnavailSaving(false)
    setUnavailSheet((s) => ({ ...s, open: false, reason: '' }))
  }

  // ── Accept availability request ──
  async function handleAcceptRequest(request: AvailabilityRequest) {
    startTransition(() =>
      updateRequests({ type: 'update', id: request.id, status: 'accepted' })
    )

    await Promise.all([
      supabase
        .from('availability_requests')
        .update({ status: 'accepted' })
        .eq('id', request.id),
      supabase
        .from('schedules')
        .delete()
        .eq('user_id', request.user_id)
        .eq('date', request.date),
    ])

    // Also remove from optimistic schedules
    const matchingSchedules = schedules.filter(
      (s) => s.user_id === request.user_id && s.date === request.date
    )
    for (const s of matchingSchedules) {
      startTransition(() => updateSchedules({ type: 'remove', id: s.id }))
    }

  }

  // ── Refuse availability request ──
  async function handleRefuseRequest(requestId: string) {
    startTransition(() =>
      updateRequests({ type: 'update', id: requestId, status: 'refused' })
    )
    await supabase
      .from('availability_requests')
      .update({ status: 'refused' })
      .eq('id', requestId)
  }

  // ── Pending requests count ──
  const pendingRequests = requests.filter((r) => r.status === 'pending')

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-5">

        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start justify-between"
        >
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Planning</h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-0.5">
              {formatDayLabel(today)} — {formatDayLabel(days[days.length - 1])}
            </p>
          </div>
          {isPatron && (
            <button
              onClick={() =>
                setAddSheet((s) => ({
                  ...s,
                  open: true,
                  staffId: profiles[0]?.id ?? '',
                  date: today,
                  startTime: '18:00',
                  endTime: '01:00',
                }))
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-opacity"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              <Plus size={15} />
              Ajouter
            </button>
          )}
        </motion.div>

        {/* ── 7-day cards ── */}
        <div className="space-y-3">
          {days.map((day, i) => {
            const isToday = day === today
            const daySchedules = schedulesForDay(day)
            const myRequest = isStaff ? requestForDay(day) : undefined
            const dayLabel = formatDayLabel(day)

            return (
              <motion.div
                key={day}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <div
                  className="glass-card overflow-hidden"
                  style={
                    isToday
                      ? { borderColor: 'var(--primary)', borderWidth: '1px' }
                      : undefined
                  }
                >
                  {/* Day header */}
                  <div className="px-4 py-3 flex items-center justify-between border-b border-[rgba(255,240,220,0.06)]">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold capitalize">{dayLabel}</span>
                      {isToday && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] font-medium uppercase tracking-widest">
                          Aujourd'hui
                        </span>
                      )}
                    </div>

                    {/* Staff: unavailability request button */}
                    {isStaff && (
                      <button
                        onClick={() =>
                          setUnavailSheet({
                            open: true,
                            date: day,
                            reason: '',
                          })
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[rgba(255,240,220,0.06)] transition-colors"
                        aria-label="Demander indisponibilité"
                        title="Demander indisponibilité"
                      >
                        <Calendar size={13} />
                      </button>
                    )}
                  </div>

                  {/* Day content */}
                  <div className="px-4 py-3 space-y-2">
                    {/* Staff view */}
                    {isStaff && (
                      <>
                        {daySchedules.length === 0 ? (
                          <div className="flex items-center justify-between">
                            <p className="text-sm text-[var(--muted-foreground)] italic">
                              Non planifié
                            </p>
                            {myRequest && <StatusBadge status={myRequest.status} />}
                          </div>
                        ) : (
                          daySchedules.map((s) => (
                            <div
                              key={s.id}
                              className="flex items-center justify-between gap-3"
                            >
                              <span className="text-sm font-mono text-[var(--foreground)]">
                                {formatTime(s.start_time)} → {formatTime(s.end_time)}
                              </span>
                              {myRequest && <StatusBadge status={myRequest.status} />}
                            </div>
                          ))
                        )}
                      </>
                    )}

                    {/* Patron view */}
                    {isPatron && (
                      <>
                        {daySchedules.length === 0 ? (
                          <p className="text-sm text-[var(--muted-foreground)] italic py-1">
                            Aucun shift planifié
                          </p>
                        ) : (
                          daySchedules.map((s) => {
                            const staffName = profileMap[s.user_id] ?? 'Inconnu'
                            return (
                              <div
                                key={s.id}
                                className="flex items-center gap-2.5"
                              >
                                <Avatar name={staffName} />
                                <div className="flex-1 min-w-0">
                                  <span className="text-sm font-medium truncate block">{staffName}</span>
                                </div>
                                <span className="text-xs text-[var(--muted-foreground)] font-mono shrink-0">
                                  {formatTime(s.start_time)} → {formatTime(s.end_time)}
                                </span>
                                <button
                                  onClick={() => handleDeleteSchedule(s.id)}
                                  className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-red-400 hover:bg-[rgba(224,82,82,0.1)] transition-colors shrink-0"
                                  aria-label="Supprimer shift"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            )
                          })
                        )}
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* ── Patron: Demandes d'indisponibilité ── */}
        {isPatron && requests.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Demandes d'indisponibilité
              </h2>
              {pendingRequests.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(251,191,36,0.15)] text-amber-400 font-medium">
                  {pendingRequests.length} en attente
                </span>
              )}
            </div>

            <AnimatePresence initial={false}>
              {requests.map((req) => {
                const staffName = profileMap[req.user_id] ?? 'Inconnu'
                return (
                  <motion.div
                    key={req.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <div className="glass-card px-4 py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={staffName} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{staffName}</p>
                            <p className="text-xs text-[var(--muted-foreground)]">
                              {formatDayLabel(req.date)}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={req.status} />
                      </div>

                      {req.reason && (
                        <p className="text-xs text-[var(--muted-foreground)] italic pl-9">
                          {req.reason}
                        </p>
                      )}

                      {req.status === 'pending' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => handleRefuseRequest(req.id)}
                            className="flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 bg-[rgba(224,82,82,0.12)] text-red-400 hover:bg-[rgba(224,82,82,0.2)] transition-colors"
                          >
                            <X size={12} />
                            Refuser
                          </button>
                          <button
                            onClick={() => handleAcceptRequest(req)}
                            className="flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 bg-[rgba(123,163,122,0.15)] text-[var(--primary)] hover:bg-[rgba(123,163,122,0.25)] transition-colors"
                          >
                            <Check size={12} />
                            Accepter
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* ── Sheet: Add schedule (patron) ── */}
      <Sheet open={addSheet.open} onOpenChange={(v) => setAddSheet((s) => ({ ...s, open: v }))}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[90dvh] overflow-y-auto"
          style={{ background: 'var(--popover)' }}
        >
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left">Ajouter un shift</SheetTitle>
          </SheetHeader>

          <div className="space-y-4 pb-6">
            {/* Staff selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                Employé
              </label>
              <select
                value={addSheet.staffId}
                onChange={(e) => setAddSheet((s) => ({ ...s, staffId: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors appearance-none"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Date */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                Date
              </label>
              <input
                type="date"
                value={addSheet.date}
                min={today}
                onChange={(e) => setAddSheet((s) => ({ ...s, date: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
              />
            </div>

            {/* Start / End time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                  Début
                </label>
                <input
                  type="time"
                  value={addSheet.startTime}
                  onChange={(e) => setAddSheet((s) => ({ ...s, startTime: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                  Fin
                </label>
                <input
                  type="time"
                  value={addSheet.endTime}
                  onChange={(e) => setAddSheet((s) => ({ ...s, endTime: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
              </div>
            </div>

            {/* Save */}
            <button
              onClick={handleAddSchedule}
              disabled={addSaving || !addSheet.staffId || !addSheet.date}
              className="w-full py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              {addSaving ? 'Enregistrement…' : 'Ajouter le shift'}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ── Sheet: Request unavailability (staff) ── */}
      <Sheet
        open={unavailSheet.open}
        onOpenChange={(v) => setUnavailSheet((s) => ({ ...s, open: v }))}
      >
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[85dvh] overflow-y-auto"
          style={{ background: 'var(--popover)' }}
        >
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left">Demander une indisponibilité</SheetTitle>
          </SheetHeader>

          <div className="space-y-4 pb-6">
            {/* Date info */}
            <div className="px-3 py-2.5 rounded-xl bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
              <p className="text-sm text-[var(--muted-foreground)]">
                Jour :{' '}
                <span className="text-[var(--foreground)] font-medium capitalize">
                  {formatDayLabel(unavailSheet.date)}
                </span>
              </p>
            </div>

            {/* Reason */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                Raison (optionnel)
              </label>
              <textarea
                rows={3}
                value={unavailSheet.reason}
                onChange={(e) =>
                  setUnavailSheet((s) => ({ ...s, reason: e.target.value }))
                }
                placeholder="Ex: rendez-vous médical, voyage…"
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors resize-none"
              />
            </div>

            {/* Submit */}
            <button
              onClick={handleAddRequest}
              disabled={unavailSaving}
              className="w-full py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              {unavailSaving ? 'Envoi…' : 'Envoyer la demande'}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
