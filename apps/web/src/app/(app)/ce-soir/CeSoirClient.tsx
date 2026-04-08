'use client'

import { useEffect, useOptimistic, useState, useTransition } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, CalendarDays, Clock, Settings2, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import MomentSection from '@/components/MomentSection'
import AdminView from './AdminView'
import type { AnyTask, Message, OneOffTask, Profile, Reservation, Schedule, ShiftEvent, Task, TaskCompletion } from '@/types'
import { useAuth } from '@/components/AuthProvider'

function formatTime(timeStr: string) {
  return timeStr.slice(0, 5)
}

function getMinutesOverdue(dateStr: string, timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  const scheduled = new Date(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`)
  return Math.floor((Date.now() - scheduled.getTime()) / 60000)
}

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

type Props = {
  today: string
  todayDay: string
  isPatron: boolean
  tasks: Task[]
  oneOffTasks: OneOffTask[]
  initialCompletions: TaskCompletion[]
  reservations: Reservation[]
  messages: Message[]
  events: ShiftEvent[]
  schedule: Schedule | null
  allTasks: Task[]
  allOneOffTasks: OneOffTask[]
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
}

export default function CeSoirClient({
  today,
  todayDay,
  isPatron,
  tasks: initialTasks,
  oneOffTasks: initialOneOffTasks,
  initialCompletions,
  reservations: initialReservations,
  messages: initialMessages,
  events,
  schedule,
  allTasks,
  allOneOffTasks,
  profiles,
}: Props) {
  const { profile } = useAuth()
  const supabase = createClient()
  const [, startTransition] = useTransition()
  const [mode, setMode] = useState<'staff' | 'admin'>('staff')

  // ── Real state — updated live by Supabase Realtime ──
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [oneOffTasks, setOneOffTasks] = useState<OneOffTask[]>(initialOneOffTasks)
  const [completionsBase, setCompletionsBase] = useState<TaskCompletion[]>(initialCompletions)
  const [reservationsBase, setReservationsBase] = useState<Reservation[]>(initialReservations)
  const [messages, setMessages] = useState<Message[]>(initialMessages)

  // ── Optimistic layers — instant feedback for the current user's actions ──
  const [completions, updateCompletions] = useOptimistic(
    completionsBase,
    (state: TaskCompletion[], action: { type: 'add' | 'remove'; completion: TaskCompletion }) => {
      if (action.type === 'add') {
        // Guard against double-add (realtime may also fire for own action)
        if (state.some((c) => c.task_id === action.completion.task_id && c.completed_by === action.completion.completed_by)) return state
        return [...state, action.completion]
      }
      return state.filter(
        (c) => !(c.task_id === action.completion.task_id && c.completed_by === action.completion.completed_by)
      )
    }
  )

  const [reservations, updateReservations] = useOptimistic(
    reservationsBase,
    (state: Reservation[], updated: Reservation) =>
      state.map((r) => (r.id === updated.id ? updated : r))
  )

  // ── Realtime subscriptions ──
  useEffect(() => {
    const todayDayFromDate = FRENCH_DAYS[new Date(today + 'T12:00:00').getDay()]

    const channel = supabase
      .channel('ce-soir-realtime')

      // ── task_completions ──
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'task_completions', filter: `shift_date=eq.${today}` }, (payload) => {
        const c = payload.new as TaskCompletion
        setCompletionsBase((prev) => prev.some((x) => x.id === c.id) ? prev : [...prev, c])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'task_completions', filter: `shift_date=eq.${today}` }, (payload) => {
        const old = payload.old as { id: string }
        setCompletionsBase((prev) => prev.filter((c) => c.id !== old.id))
      })

      // ── reservations ──
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reservations', filter: `date=eq.${today}` }, (payload) => {
        const r = payload.new as Reservation
        setReservationsBase((prev) => prev.some((x) => x.id === r.id) ? prev : [...prev, r])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reservations', filter: `date=eq.${today}` }, (payload) => {
        const r = payload.new as Reservation
        setReservationsBase((prev) => prev.map((x) => x.id === r.id ? r : x))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'reservations', filter: `date=eq.${today}` }, (payload) => {
        const old = payload.old as { id: string }
        setReservationsBase((prev) => prev.filter((r) => r.id !== old.id))
      })

      // ── messages ──
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `date=eq.${today}` }, (payload) => {
        const m = payload.new as Message
        setMessages((prev) => prev.some((x) => x.id === m.id) ? prev : [m, ...prev])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `date=eq.${today}` }, (payload) => {
        const old = payload.old as { id: string }
        setMessages((prev) => prev.filter((m) => m.id !== old.id))
      })

      // ── tasks (re-fetch on change — server-side filtering is complex) ──
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, async () => {
        const { data } = await supabase.from('tasks').select('*').contains('days', [todayDayFromDate]).order('priority')
        if (data) {
          const userId = profile?.id ?? ''
          setTasks((data as Task[]).filter(
            (t) => isPatron || t.assigned_to.length === 0 || t.assigned_to.includes(userId)
          ))
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'one_off_tasks' }, async () => {
        const { data } = await supabase.from('one_off_tasks').select('*').eq('date', today).order('priority')
        if (data) {
          const userId = profile?.id ?? ''
          setOneOffTasks((data as OneOffTask[]).filter(
            (t) => isPatron || t.assigned_to.length === 0 || t.assigned_to.includes(userId)
          ))
        }
      })

      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [today]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleToggle(task: AnyTask, type: 'recurring' | 'one_off') {
    if (!profile) return
    // Find only the current user's own completion for this task
    const existing = completions.find((c) => c.task_id === task.id && c.completed_by === profile.id)
    const optimisticCompletion: TaskCompletion = {
      id: crypto.randomUUID(), task_id: task.id, task_type: type,
      shift_date: today, completed_by: profile.id, moment: task.moment,
      completed_at: new Date().toISOString(),
    }
    if (existing) {
      startTransition(() => updateCompletions({ type: 'remove', completion: existing }))
      await supabase.from('task_completions').delete().eq('task_id', task.id).eq('shift_date', today).eq('completed_by', profile.id)
    } else {
      startTransition(() => updateCompletions({ type: 'add', completion: optimisticCompletion }))
      await supabase.from('task_completions').insert({ task_id: task.id, task_type: type, shift_date: today, completed_by: profile.id, moment: task.moment })
    }
  }

  async function handleArrival(reservation: Reservation) {
    if (!profile) return
    const newStatus = reservation.status === 'arrive' ? 'attendu' : 'arrive'
    const updated = { ...reservation, status: newStatus as 'attendu' | 'arrive', arrived_by: profile.id }
    startTransition(() => updateReservations(updated))
    await supabase.from('reservations').update({ status: newStatus, arrived_by: profile.id }).eq('id', reservation.id)
  }

  const completedIds = new Set(completions.map((c) => c.task_id))
  const allTasksMerged: AnyTask[] = [...tasks, ...oneOffTasks]
  const tasksByMoment = {
    ouverture: allTasksMerged.filter((t) => t.moment === 'ouverture'),
    service: allTasksMerged.filter((t) => t.moment === 'service'),
    fermeture: allTasksMerged.filter((t) => t.moment === 'fermeture'),
  }
  const ouvertureCheckable = tasksByMoment.ouverture.filter((t) => !t.is_reminder)
  const fermetureLocked = ouvertureCheckable.length > 0 && ouvertureCheckable.filter((t) => completedIds.has(t.id)).length < ouvertureCheckable.length

  const dateLabel = new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const dateCapitalized = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)
  const arrivedCount = reservations.filter((r) => r.status === 'arrive').length
  const totalCovers = reservations.reduce((sum, r) => sum + r.covers, 0)

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Ce Soir</h1>
              <p className="text-sm text-[var(--muted-foreground)] mt-0.5">{dateCapitalized}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isPatron && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
                  <button
                    onClick={() => setMode('staff')}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-200"
                    style={mode === 'staff'
                      ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                      : { color: 'var(--muted-foreground)' }
                    }
                  >
                    <Users size={11} />
                    Staff
                  </button>
                  <button
                    onClick={() => setMode('admin')}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-200"
                    style={mode === 'admin'
                      ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                      : { color: 'var(--muted-foreground)' }
                    }
                  >
                    <Settings2 size={11} />
                    Admin
                  </button>
                </div>
              )}

              {profile && mode === 'staff' && (
                <div className="text-right">
                  <p className="text-sm font-medium">{profile.name}</p>
                  {schedule && (
                    <p className="text-xs text-[var(--muted-foreground)] flex items-center justify-end gap-1 mt-0.5">
                      <Clock size={10} />
                      {formatTime(schedule.start_time)} – {formatTime(schedule.end_time)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* ── ADMIN MODE ── */}
        {mode === 'admin' && (
          <AdminView
            today={today}
            allTasks={allTasks}
            allOneOffTasks={allOneOffTasks}
            profiles={profiles}
            currentUserId={profile?.id ?? ''}
          />
        )}

        {/* ── STAFF MODE ── */}
        {mode === 'staff' && (
          <>
            {/* Event */}
            {events.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
                <div className="glass-card px-4 py-3 border-l-2" style={{ borderLeftColor: 'var(--primary)' }}>
                  <p className="text-[10px] uppercase tracking-widest text-[var(--primary)] mb-1">Événement</p>
                  <p className="font-semibold">{events[0].title}</p>
                  {events[0].description && <p className="text-sm text-[var(--muted-foreground)] mt-1">{events[0].description}</p>}
                </div>
              </motion.div>
            )}

            {/* Messages */}
            {messages.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="space-y-2">
                {messages.map((msg) => (
                  <div key={msg.id} className="glass-card px-4 py-3 flex gap-3">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                    <p className="text-sm">{msg.content}</p>
                  </div>
                ))}
              </motion.div>
            )}

            {/* Reservations */}
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Réservations</h2>
                {reservations.length > 0 && (
                  <div className="flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
                    <span className="flex items-center gap-1"><Users size={10} />{totalCovers} couverts</span>
                    <span>{arrivedCount}/{reservations.length} arrivés</span>
                  </div>
                )}
              </div>
              {reservations.length === 0 ? (
                <div className="glass-card px-4 py-4 text-center">
                  <CalendarDays size={18} className="mx-auto mb-2 text-[var(--muted-foreground)]" />
                  <p className="text-sm text-[var(--muted-foreground)]">Aucune réservation ce soir</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {[...reservations].sort((a, b) => a.time.localeCompare(b.time)).map((r) => {
                    const overdue = r.status === 'attendu' ? getMinutesOverdue(today, r.time) : 0
                    const isLate = overdue >= 15
                    const isVeryLate = overdue >= 30
                    return (
                      <motion.button key={r.id} layout whileTap={{ scale: 0.98 }} onClick={() => handleArrival(r)} className="w-full text-left">
                        <div className="glass-card glass-card-hover px-4 py-3 flex items-center justify-between gap-3 transition-all duration-200"
                          style={r.status === 'arrive' ? { borderColor: 'rgba(123,163,122,0.3)' } : isVeryLate ? { borderColor: 'rgba(224,82,82,0.4)' } : isLate ? { borderColor: 'rgba(251,191,36,0.3)' } : undefined}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm truncate">{r.name}</span>
                              {r.status === 'arrive' && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] shrink-0">Arrivé</span>}
                              {isVeryLate && r.status === 'attendu' && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(224,82,82,0.2)] text-red-400 shrink-0">{overdue}min</span>}
                              {isLate && !isVeryLate && r.status === 'attendu' && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(251,191,36,0.15)] text-amber-400 shrink-0">{overdue}min</span>}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs text-[var(--muted-foreground)]">{formatTime(r.time)}</span>
                              <span className="text-xs text-[var(--muted-foreground)]">·</span>
                              <span className="text-xs text-[var(--muted-foreground)]">{r.covers} cvt</span>
                              <span className="text-xs text-[var(--muted-foreground)]">·</span>
                              <span className="text-xs text-[var(--muted-foreground)] capitalize">{r.seating}</span>
                            </div>
                            {r.notes && <p className="text-xs text-[var(--muted-foreground)] mt-1 italic">{r.notes}</p>}
                          </div>
                          <div className="w-5 h-5 rounded-full border-2 shrink-0 transition-all duration-200 flex items-center justify-center"
                            style={{ borderColor: r.status === 'arrive' ? 'var(--primary)' : 'rgba(255,240,220,0.2)', background: r.status === 'arrive' ? 'var(--primary)' : 'transparent' }}
                          >
                            {r.status === 'arrive' && <div className="w-2 h-2 rounded-full bg-[var(--primary-foreground)]" />}
                          </div>
                        </div>
                      </motion.button>
                    )
                  })}
                </div>
              )}
            </motion.div>

            {/* Tasks by moment */}
            {(['ouverture', 'service', 'fermeture'] as const).map((moment, i) => (
              tasksByMoment[moment].length > 0 && (
                <motion.div key={moment} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.04 }}>
                  <MomentSection
                    moment={moment}
                    tasks={tasksByMoment[moment]}
                    completedTaskIds={completedIds}
                    onToggle={handleToggle}
                    locked={moment === 'fermeture' && fermetureLocked}
                    lockedMessage="Complète l'ouverture pour débloquer la fermeture"
                  />
                </motion.div>
              )
            ))}
          </>
        )}

      </div>
    </div>
  )
}
