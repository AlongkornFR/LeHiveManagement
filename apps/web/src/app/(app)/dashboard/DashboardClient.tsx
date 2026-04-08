'use client'

import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { CalendarDays, MessageSquare, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Message, OneOffTask, Profile, Reservation, Schedule, Task, TaskCompletion } from '@/types'

// ─── Circular progress ────────────────────────────────────────
function CircleProgress({ percent, size = 72 }: { percent: number; size?: number }) {
  const strokeW = 5
  const r = (size - strokeW * 2) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.min(Math.max(percent, 0), 100)
  const offset = c * (1 - clamped / 100)
  const color = clamped >= 100 ? 'var(--primary)' : clamped > 0 ? '#E8A24A' : 'rgba(255,240,220,0.15)'
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle
        cx={size / 2} cy={size / 2} r={r}
        stroke="rgba(255,240,220,0.08)" strokeWidth={strokeW} fill="none"
      />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        stroke={color} strokeWidth={strokeW} fill="none"
        strokeDasharray={c}
        strokeDashoffset={clamped > 0 ? offset : c}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 0.8s ease, stroke 0.4s ease' }}
      />
    </svg>
  )
}

// ─── Types ────────────────────────────────────────────────────
type Props = {
  today: string
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
  tasks: Task[]
  oneOffTasks: OneOffTask[]
  completions: TaskCompletion[]
  schedules: Schedule[]
  reservations: Reservation[]
  messages: Message[]
}

const MOMENT_LABELS = { ouverture: 'Ouverture', service: 'Service', fermeture: 'Fermeture' } as const

// ─── Component ────────────────────────────────────────────────
export default function DashboardClient({
  today, profiles, tasks, oneOffTasks, completions, schedules, reservations, messages,
}: Props) {
  const supabase = createClient()

  // Live reload on completion changes
  useEffect(() => {
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_completions', filter: `shift_date=eq.${today}` }, () => window.location.reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules', filter: `date=eq.${today}` }, () => window.location.reload())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [today]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Per-staff stats ──
  const allActionableTasks = [...tasks, ...oneOffTasks].filter((t) => !t.is_reminder)
  const workingUserIds = new Set(schedules.map((s) => s.user_id))

  const staffStats = profiles
    .filter((p) => p.role !== 'patron')
    .map((p) => {
      const schedule = schedules.find((s) => s.user_id === p.id) ?? null
      const assignedTasks = allActionableTasks.filter(
        (t) => t.assigned_to.length === 0 || t.assigned_to.includes(p.id)
      )
      const completedCount = completions.filter((c) => c.completed_by === p.id).length
      const total = assignedTasks.length
      const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0
      return { ...p, schedule, total, completedCount, percent }
    })
    .filter((s) => workingUserIds.size === 0 || workingUserIds.has(s.id))

  // ── Per-moment stats (across whole team) ──
  const completedTaskIds = new Set(completions.map((c) => c.task_id))
  const momentStats = (['ouverture', 'service', 'fermeture'] as const).map((moment) => {
    const momentTasks = allActionableTasks.filter((t) => t.moment === moment)
    const done = momentTasks.filter((t) => completedTaskIds.has(t.id)).length
    return { moment, total: momentTasks.length, done }
  })

  // ── Quick stats ──
  const arrivedCount = reservations.filter((r) => r.status === 'arrive').length
  const totalCovers = reservations.reduce((s, r) => s + r.covers, 0)
  const dateLabel = new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
  const dateCapitalized = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-0.5">{dateCapitalized}</p>
        </motion.div>

        {/* Quick stats */}
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="grid grid-cols-3 gap-3"
        >
          {[
            { icon: CalendarDays, label: 'Réservations', value: reservations.length, sub: `${arrivedCount} arrivés` },
            { icon: Users, label: 'Couverts', value: totalCovers, sub: `${arrivedCount} arrivés` },
            { icon: MessageSquare, label: 'Messages', value: messages.length, sub: '' },
          ].map(({ icon: Icon, label, value, sub }) => (
            <div key={label} className="glass-card px-3 py-4 flex flex-col items-center gap-1">
              <Icon size={16} className="text-[var(--muted-foreground)]" />
              <p className="text-2xl font-bold leading-none">{value}</p>
              <p className="text-[10px] text-[var(--muted-foreground)] text-center">{label}</p>
              {sub && <p className="text-[10px] text-[var(--primary)]">{sub}</p>}
            </div>
          ))}
        </motion.div>

        {/* Staff progression */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.09 }}>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted-foreground)] mb-3">
            Équipe ce soir
          </h2>
          {staffStats.length === 0 ? (
            <div className="glass-card px-4 py-8 text-center">
              <p className="text-sm text-[var(--muted-foreground)]">Aucun shift planifié ce soir</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {staffStats.map((staff, i) => (
                <motion.div
                  key={staff.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.12 + i * 0.05 }}
                  className="glass-card px-4 py-5 flex flex-col items-center gap-3"
                >
                  {/* Circle */}
                  <div className="relative">
                    <CircleProgress percent={staff.percent} size={76} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-base font-bold">{staff.percent}%</span>
                    </div>
                  </div>
                  {/* Info */}
                  <div className="text-center">
                    <p className="text-sm font-semibold truncate max-w-[110px]">{staff.name}</p>
                    {staff.schedule ? (
                      <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 font-mono">
                        {staff.schedule.start_time.slice(0, 5)} → {staff.schedule.end_time.slice(0, 5)}
                      </p>
                    ) : null}
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      {staff.completedCount}/{staff.total} tâches
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Moment progression */}
        {allActionableTasks.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted-foreground)] mb-3">
              Progression de la soirée
            </h2>
            <div className="glass-card px-4 py-4 space-y-4">
              {momentStats.map(({ moment, total, done }, i) => {
                if (total === 0) return null
                const pct = Math.round((done / total) * 100)
                return (
                  <div key={moment}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium">{MOMENT_LABELS[moment]}</span>
                      <span className="text-xs text-[var(--muted-foreground)]">{done}/{total}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[rgba(255,240,220,0.06)] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: pct === 100 ? 'var(--primary)' : '#E8A24A' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.9, ease: 'easeOut', delay: 0.25 + i * 0.08 }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}

      </div>
    </div>
  )
}
