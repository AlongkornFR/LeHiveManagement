'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Star } from 'lucide-react'
import type { DebriefWithProfile } from './page'

// ─── Types ────────────────────────────────────────────────────

type Props = {
  debriefs: DebriefWithProfile[]
  weekStart: string
  weekEnd: string
  weekOffset: number
}

// ─── Helpers ──────────────────────────────────────────────────

function avgScore(d: DebriefWithProfile): number {
  return (
    (d.global_score + d.service_score + d.coordination_score + d.ambiance_score + d.proprete_score) /
    5
  )
}

function scoreColor(score: number): string {
  if (score >= 4) return 'text-emerald-400'
  if (score === 3) return 'text-amber-400'
  return 'text-red-400'
}

function scoreBg(score: number): string {
  if (score >= 4) return 'bg-[rgba(52,211,153,0.15)] text-emerald-400'
  if (score === 3) return 'bg-[rgba(251,191,36,0.15)] text-amber-400'
  return 'bg-[rgba(224,82,82,0.12)] text-red-400'
}

function formatWeekLabel(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  })
}

function formatDayLabel(dateStr: string): string {
  const label = new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

const SCORE_CATEGORIES: { key: keyof DebriefWithProfile; label: string }[] = [
  { key: 'global_score', label: 'Globale' },
  { key: 'service_score', label: 'Service' },
  { key: 'coordination_score', label: 'Coordination' },
  { key: 'ambiance_score', label: 'Ambiance' },
  { key: 'proprete_score', label: 'Propreté' },
]

const COMMENT_FIELDS: { key: keyof DebriefWithProfile; label: string }[] = [
  { key: 'service_comment', label: 'Service' },
  { key: 'coordination_comment', label: 'Coordination' },
  { key: 'ambiance_comment', label: 'Ambiance' },
  { key: 'proprete_comment', label: 'Propreté' },
]

// ─── Mini score badge ─────────────────────────────────────────

function ScoreBadge({ score, label }: { score: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`text-xs font-bold px-1.5 py-0.5 rounded-lg ${scoreBg(score)}`}>
        {score}
      </span>
      <span className="text-[9px] text-[var(--muted-foreground)] uppercase tracking-wide">
        {label}
      </span>
    </div>
  )
}

// ─── Mini stars row ───────────────────────────────────────────

function MiniStars({ score }: { score: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((v) => (
        <Star
          key={v}
          size={10}
          className={
            v <= score
              ? 'fill-[var(--primary)] text-[var(--primary)]'
              : 'text-[rgba(255,240,220,0.2)]'
          }
        />
      ))}
    </div>
  )
}

// ─── Debrief card ─────────────────────────────────────────────

function DebriefCard({ debrief, index }: { debrief: DebriefWithProfile; index: number }) {
  const [expanded, setExpanded] = useState(false)
  const avg = avgScore(debrief)
  const staffName = debrief.profiles?.name ?? 'Inconnu'

  const hasComments =
    debrief.service_comment ||
    debrief.coordination_comment ||
    debrief.ambiance_comment ||
    debrief.proprete_comment ||
    debrief.suggestions

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
    >
      <div className="glass-card overflow-hidden">
        {/* Card header */}
        <div className="px-4 py-3.5">
          <div className="flex items-start justify-between gap-3 mb-3">
            {/* Staff name + average */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] flex items-center justify-center text-sm font-bold shrink-0">
                {staffName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{staffName}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <MiniStars score={Math.round(avg)} />
                </div>
              </div>
            </div>

            {/* Average score */}
            <div className="text-right shrink-0">
              <span className={`text-lg font-bold ${scoreColor(Math.round(avg))}`}>
                {avg.toFixed(1)}
              </span>
              <span className="text-xs text-[var(--muted-foreground)]">/5</span>
            </div>
          </div>

          {/* Mini score badges */}
          <div className="flex gap-2 flex-wrap">
            {SCORE_CATEGORIES.map(({ key, label }) => (
              <ScoreBadge
                key={key}
                score={debrief[key] as number}
                label={label}
              />
            ))}
          </div>

          {/* Expand toggle */}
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

        {/* Expandable comments */}
        <AnimatePresence>
          {expanded && hasComments && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 pt-3 border-t border-[rgba(255,240,220,0.06)] space-y-3">
                {COMMENT_FIELDS.map(({ key, label }) => {
                  const comment = debrief[key] as string | null
                  if (!comment) return null
                  return (
                    <div key={key}>
                      <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mb-0.5">
                        {label}
                      </p>
                      <p className="text-sm">{comment}</p>
                    </div>
                  )
                })}
                {debrief.suggestions && (
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mb-0.5">
                      Suggestions
                    </p>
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

// ─── Main component ───────────────────────────────────────────

export default function DebriefListClient({
  debriefs,
  weekStart,
  weekEnd,
  weekOffset,
}: Props) {
  const router = useRouter()

  function navigate(delta: number) {
    const newOffset = weekOffset + delta
    router.push(`/debriefs?week=${newOffset}`)
  }

  // Group debriefs by date
  const byDate = debriefs.reduce<Record<string, DebriefWithProfile[]>>((acc, d) => {
    if (!acc[d.date]) acc[d.date] = []
    acc[d.date].push(d)
    return acc
  }, {})
  const sortedDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a))

  const isCurrentWeek = weekOffset === 0

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold tracking-tight">Bilans de service</h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-0.5">
            {isCurrentWeek ? 'Cette semaine' : `Semaine du ${formatWeekLabel(weekStart)}`}
          </p>
        </motion.div>

        {/* Week navigation */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="glass-card px-4 py-3 flex items-center justify-between gap-3"
        >
          <button
            onClick={() => navigate(-1)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[rgba(255,240,220,0.06)] transition-colors"
            aria-label="Semaine précédente"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="text-center flex-1">
            <p className="text-sm font-medium">
              {formatWeekLabel(weekStart)} – {formatWeekLabel(weekEnd)}
            </p>
            {isCurrentWeek && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.2)] text-[var(--primary)] font-medium uppercase tracking-widest">
                Semaine actuelle
              </span>
            )}
          </div>

          <button
            onClick={() => navigate(1)}
            disabled={weekOffset >= 0}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[rgba(255,240,220,0.06)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Semaine suivante"
          >
            <ChevronRight size={16} />
          </button>
        </motion.div>

        {/* Summary stats */}
        {debriefs.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="grid grid-cols-3 gap-3"
          >
            {/* Total debriefs */}
            <div className="glass-card px-3 py-3 text-center">
              <p className="text-xl font-bold">{debriefs.length}</p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mt-0.5">
                Débriefs
              </p>
            </div>
            {/* Avg score */}
            <div className="glass-card px-3 py-3 text-center">
              <p className={`text-xl font-bold ${scoreColor(Math.round(debriefs.reduce((s, d) => s + avgScore(d), 0) / debriefs.length))}`}>
                {(debriefs.reduce((s, d) => s + avgScore(d), 0) / debriefs.length).toFixed(1)}
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mt-0.5">
                Moy. /5
              </p>
            </div>
            {/* Days with debriefs */}
            <div className="glass-card px-3 py-3 text-center">
              <p className="text-xl font-bold">{sortedDates.length}</p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] mt-0.5">
                Jours
              </p>
            </div>
          </motion.div>
        )}

        {/* Debriefs grouped by date */}
        {sortedDates.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            <div className="glass-card px-4 py-8 text-center">
              <p className="text-[var(--muted-foreground)] text-sm">
                Aucun débrief cette semaine
              </p>
            </div>
          </motion.div>
        ) : (
          <div className="space-y-6">
            {sortedDates.map((date, dateIndex) => (
              <motion.div
                key={date}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + dateIndex * 0.05 }}
                className="space-y-3"
              >
                {/* Date heading */}
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                    {formatDayLabel(date)}
                  </h2>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    · {byDate[date].length} bilan{byDate[date].length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Cards for this day */}
                <div className="space-y-3">
                  {byDate[date].map((debrief, i) => (
                    <DebriefCard key={debrief.id} debrief={debrief} index={i} />
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
