'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CalendarDays, ChevronDown, ChevronUp, MessageSquare, Star, Users } from 'lucide-react'
import Link from 'next/link'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { createClient } from '@/lib/supabase/client'
import type { Message, OneOffTask, Profile, Reservation, Schedule, Task, TaskCompletion } from '@/types'

// ─── Types ────────────────────────────────────────────────────
export type Debrief = {
  id: string
  user_id: string
  date: string
  global_score: number
  service_score: number
  coordination_score: number
  ambiance_score: number
  proprete_score: number
  service_comment: string | null
  coordination_comment: string | null
  ambiance_comment: string | null
  proprete_comment: string | null
  suggestions: string | null
  created_at: string
  profiles: { name: string } | null
}

type ReservationRow = { date: string; covers: number }
type Period = 'jour' | 'semaine' | 'mois'
type Metric = 'reservations' | 'couverts'

type ChartPoint = { label: string; reservations: number; couverts: number }

function buildChartData(history: ReservationRow[], period: Period, today: string): ChartPoint[] {
  // Aggregate raw rows into a map: date → { reservations, covers }
  const byDate = history.reduce<Record<string, { reservations: number; couverts: number }>>((acc, r) => {
    if (!acc[r.date]) acc[r.date] = { reservations: 0, couverts: 0 }
    acc[r.date].reservations += 1
    acc[r.date].couverts += r.covers
    return acc
  }, {})

  if (period === 'jour') {
    // Last 30 days
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(today + 'T12:00:00')
      d.setDate(d.getDate() - (29 - i))
      const key = d.toLocaleDateString('fr-CA')
      const label = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
      return { label, ...(byDate[key] ?? { reservations: 0, couverts: 0 }) }
    })
  }

  if (period === 'semaine') {
    // Last 12 weeks — group by ISO week starting Monday
    const weeks: ChartPoint[] = []
    for (let w = 11; w >= 0; w--) {
      const monday = new Date(today + 'T12:00:00')
      const dow = monday.getDay() === 0 ? 6 : monday.getDay() - 1
      monday.setDate(monday.getDate() - dow - w * 7)
      const sunday = new Date(monday)
      sunday.setDate(sunday.getDate() + 6)
      let res = 0, cov = 0
      for (let d = new Date(monday); d <= sunday; d.setDate(d.getDate() + 1)) {
        const key = d.toLocaleDateString('fr-CA')
        res += byDate[key]?.reservations ?? 0
        cov += byDate[key]?.couverts ?? 0
      }
      const label = monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
      weeks.push({ label, reservations: res, couverts: cov })
    }
    return weeks
  }

  // Mois — last 6 months
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today + 'T12:00:00')
    d.setDate(1)
    d.setMonth(d.getMonth() - (5 - i))
    const year = d.getFullYear()
    const month = d.getMonth()
    let res = 0, cov = 0
    Object.entries(byDate).forEach(([date, val]) => {
      const dd = new Date(date + 'T12:00:00')
      if (dd.getFullYear() === year && dd.getMonth() === month) {
        res += val.reservations
        cov += val.couverts
      }
    })
    const label = d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })
    return { label, reservations: res, couverts: cov }
  })
}

// ─── Custom tooltip ───────────────────────────────────────────
function CustomTooltip({ active, payload, label, metric }: {
  active?: boolean; payload?: { value: number }[]; label?: string; metric: Metric
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="px-3 py-2 rounded-xl text-xs font-medium" style={{ background: 'var(--popover)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
      <p className="text-[var(--muted-foreground)] mb-0.5">{label}</p>
      <p style={{ color: 'var(--primary)' }}>{payload[0].value} {metric === 'reservations' ? 'résas' : 'couverts'}</p>
    </div>
  )
}

type Props = {
  today: string
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
  tasks: Task[]
  oneOffTasks: OneOffTask[]
  completions: TaskCompletion[]
  schedules: Schedule[]
  reservations: Reservation[]
  messages: Message[]
  debriefs: Debrief[]
  reservationHistory: ReservationRow[]
  bannedIds: string[]
}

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
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,240,220,0.08)" strokeWidth={strokeW} fill="none" />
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

// ─── Debrief helpers ──────────────────────────────────────────
function avgScore(d: Debrief): number {
  return (d.global_score + d.service_score + d.coordination_score + d.ambiance_score + d.proprete_score) / 5
}
function scoreColor(score: number) {
  if (score >= 4) return 'text-emerald-400'
  if (score === 3) return 'text-amber-400'
  return 'text-red-400'
}
function scoreBg(score: number) {
  if (score >= 4) return 'bg-[rgba(52,211,153,0.15)] text-emerald-400'
  if (score === 3) return 'bg-[rgba(251,191,36,0.15)] text-amber-400'
  return 'bg-[rgba(224,82,82,0.12)] text-red-400'
}

function MiniStars({ score }: { score: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((v) => (
        <Star key={v} size={10}
          className={v <= score ? 'fill-[var(--primary)] text-[var(--primary)]' : 'text-[rgba(255,240,220,0.2)]'}
        />
      ))}
    </div>
  )
}

function ScoreBadge({ score, label }: { score: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`text-xs font-bold px-1.5 py-0.5 rounded-lg ${scoreBg(score)}`}>{score}</span>
      <span className="text-[9px] text-[var(--muted-foreground)] uppercase tracking-wide">{label}</span>
    </div>
  )
}

const SCORE_CATEGORIES = [
  { key: 'global_score' as keyof Debrief, label: 'Globale' },
  { key: 'service_score' as keyof Debrief, label: 'Service' },
  { key: 'coordination_score' as keyof Debrief, label: 'Coordination' },
  { key: 'ambiance_score' as keyof Debrief, label: 'Ambiance' },
  { key: 'proprete_score' as keyof Debrief, label: 'Propreté' },
]

const COMMENT_FIELDS = [
  { key: 'service_comment' as keyof Debrief, label: 'Service' },
  { key: 'coordination_comment' as keyof Debrief, label: 'Coordination' },
  { key: 'ambiance_comment' as keyof Debrief, label: 'Ambiance' },
  { key: 'proprete_comment' as keyof Debrief, label: 'Propreté' },
]

function DebriefCard({ debrief, index }: { debrief: Debrief; index: number }) {
  const [expanded, setExpanded] = useState(false)
  const avg = avgScore(debrief)
  const staffName = debrief.profiles?.name ?? 'Inconnu'
  const hasComments = debrief.service_comment || debrief.coordination_comment || debrief.ambiance_comment || debrief.proprete_comment || debrief.suggestions

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
      <div className="glass-card overflow-hidden">
        <div className="px-4 py-3.5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] flex items-center justify-center text-sm font-bold shrink-0">
                {staffName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{staffName}</p>
                <MiniStars score={Math.round(avg)} />
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className={`text-lg font-bold ${scoreColor(Math.round(avg))}`}>{avg.toFixed(1)}</span>
              <span className="text-xs text-[var(--muted-foreground)]"> ·</span>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            {SCORE_CATEGORIES.map(({ key, label }) => (
              <ScoreBadge key={key} score={debrief[key] as number} label={label} />
            ))}
          </div>
          {hasComments && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 mt-3 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {expanded ? 'Masquer les commentaires' : 'Voir les commentaires'}
            </button>
          )}
        </div>
        <AnimatePresence>
          {expanded && hasComments && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 pt-3 border-t border-[rgba(255,240,220,0.06)] space-y-3">
                {COMMENT_FIELDS.map(({ key, label }) => {
                  const comment = debrief[key] as string | null
                  if (!comment) return null
                  return (
                    <div key={key}>
                      <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mb-0.5">{label}</p>
                      <p className="text-sm">{comment}</p>
                    </div>
                  )
                })}
                {debrief.suggestions && (
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mb-0.5">Suggestions</p>
                    <p className="text-sm">{debrief.suggestions}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

const MOMENT_LABELS = { ouverture: 'Ouverture', service: 'Service', fermeture: 'Fermeture' } as const

// ─── Component ────────────────────────────────────────────────
export default function DashboardClient({
  today, profiles, tasks, oneOffTasks, completions, schedules, reservations, messages, debriefs, reservationHistory, bannedIds,
}: Props) {
  const bannedSet = new Set(bannedIds)
  const supabase = createClient()
  const [period, setPeriod] = useState<Period>('semaine')
  const [metric, setMetric] = useState<Metric>('reservations')
  const chartData = useMemo(() => buildChartData(reservationHistory, period, today), [reservationHistory, period, today])

  useEffect(() => {
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_completions', filter: `shift_date=eq.${today}` }, () => window.location.reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules', filter: `date=eq.${today}` }, () => window.location.reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'debriefs', filter: `date=eq.${today}` }, () => window.location.reload())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [today]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Per-staff stats ──
  const allActionableTasks = [...tasks, ...oneOffTasks].filter((t) => !t.is_reminder)
  const workingUserIds = new Set(schedules.map((s) => s.user_id))

  const staffStats = profiles
    .filter((p) => p.role !== 'patron' && !bannedSet.has(p.id))
    .map((p) => {
      const schedule = schedules.find((s) => s.user_id === p.id) ?? null
      const assignedTasks = allActionableTasks.filter(
        (t) => t.assigned_to.length === 0 || t.assigned_to.includes(p.id)
      )
      const assignedTaskIds = new Set(assignedTasks.map((t) => t.id))
      const completedCount = completions.filter(
        (c) => c.completed_by === p.id && assignedTaskIds.has(c.task_id)
      ).length
      const total = assignedTasks.length
      const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0
      return { ...p, schedule, total, completedCount, percent }
    })
    .filter((s) => workingUserIds.size === 0 || workingUserIds.has(s.id))

  // ── Per-moment stats ──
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
          <Link href="/reservations" className="glass-card glass-card-hover px-3 py-4 flex flex-col items-center gap-1">
            <CalendarDays size={16} className="text-[var(--muted-foreground)]" />
            <p className="text-2xl font-bold leading-none">{reservations.length}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] text-center">Réservations</p>
            {arrivedCount > 0 && <p className="text-[10px] text-[var(--primary)]">{arrivedCount} arrivés</p>}
          </Link>
          <Link href="/reservations" className="glass-card glass-card-hover px-3 py-4 flex flex-col items-center gap-1">
            <Users size={16} className="text-[var(--muted-foreground)]" />
            <p className="text-2xl font-bold leading-none">{totalCovers}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] text-center">Couverts</p>
            {arrivedCount > 0 && <p className="text-[10px] text-[var(--primary)]">{arrivedCount} arrivés</p>}
          </Link>
          <div className="glass-card px-3 py-4 flex flex-col items-center gap-1">
            <MessageSquare size={16} className="text-[var(--muted-foreground)]" />
            <p className="text-2xl font-bold leading-none">{messages.length}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] text-center">Messages</p>
          </div>
        </motion.div>

        {/* Reservations chart */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
          <div className="glass-card px-4 pt-4 pb-3">
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold">Réservations</h2>
                <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">
                  {period === 'jour' ? '30 derniers jours' : period === 'semaine' ? '12 dernières semaines' : '6 derniers mois'}
                </p>
              </div>
              {/* Metric toggle */}
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
                {(['reservations', 'couverts'] as Metric[]).map((m) => (
                  <button key={m} onClick={() => setMetric(m)}
                    className="px-2 py-1 rounded-md text-[10px] font-medium capitalize transition-all"
                    style={metric === m ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { color: 'var(--muted-foreground)' }}
                  >{m === 'reservations' ? 'Résas' : 'Couverts'}</button>
                ))}
              </div>
            </div>

            {/* Chart */}
            <ResponsiveContainer width="100%" height={140}>
              <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <defs>
                  <linearGradient id="resGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,240,220,0.05)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'rgba(255,240,220,0.35)', fontSize: 9 }}
                  tickLine={false}
                  axisLine={false}
                  interval={period === 'jour' ? 6 : period === 'semaine' ? 2 : 0}
                />
                <YAxis
                  tick={{ fill: 'rgba(255,240,220,0.35)', fontSize: 9 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<CustomTooltip metric={metric} />} />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#resGradient)"
                  dot={false}
                  activeDot={{ r: 4, fill: 'var(--primary)', strokeWidth: 0 }}
                  isAnimationActive={true}
                  animationDuration={800}
                />
              </AreaChart>
            </ResponsiveContainer>

            {/* Period toggle */}
            <div className="flex gap-1 mt-2 p-0.5 rounded-lg bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
              {([['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']] as [Period, string][]).map(([p, label]) => (
                <button key={p} onClick={() => setPeriod(p)}
                  className="flex-1 py-1.5 rounded-md text-[11px] font-medium transition-all"
                  style={period === p ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { color: 'var(--muted-foreground)' }}
                >{label}</button>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Staff on shift */}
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
                  className="glass-card px-4 py-5 flex flex-col items-center gap-2"
                >
                  <div className="relative">
                    <CircleProgress percent={staff.percent} size={76} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-base font-bold">{staff.percent}%</span>
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold truncate max-w-[110px]">{staff.name}</p>
                    {staff.schedule && (
                      <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 font-mono">
                        {staff.schedule.start_time.slice(0, 5)} → {staff.schedule.end_time.slice(0, 5)}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      {staff.total === 0 ? 'Pas de tâche' : `${staff.completedCount}/${staff.total} tâches`}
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

        {/* Bilans du soir */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Bilans du soir
            </h2>
            {debriefs.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.15)] text-[var(--primary)] font-medium">
                {debriefs.length} soumis
              </span>
            )}
          </div>
          {debriefs.length === 0 ? (
            <div className="glass-card px-4 py-6 text-center">
              <p className="text-sm text-[var(--muted-foreground)]">Aucun bilan soumis ce soir</p>
            </div>
          ) : (
            <div className="space-y-3">
              {debriefs.map((d, i) => (
                <DebriefCard key={d.id} debrief={d} index={i} />
              ))}
            </div>
          )}
        </motion.div>

      </div>
    </div>
  )
}
