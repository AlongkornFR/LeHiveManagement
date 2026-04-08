'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/components/AuthProvider'
import type { Debrief } from './page'

// ─── Types ────────────────────────────────────────────────────

type ScoreKey = 'global' | 'service' | 'coordination' | 'ambiance' | 'proprete'
type CommentKey = 'service_comment' | 'coordination_comment' | 'ambiance_comment' | 'proprete_comment'

type Props = {
  today: string
  userId: string
  existingDebrief: Debrief | null
}

type Scores = Record<ScoreKey, number>
type Comments = Record<CommentKey, string>

// ─── Constants ────────────────────────────────────────────────

const SCORE_CATEGORIES: { key: ScoreKey; label: string }[] = [
  { key: 'global', label: 'Note globale' },
  { key: 'service', label: 'Service' },
  { key: 'coordination', label: 'Coordination' },
  { key: 'ambiance', label: 'Ambiance' },
  { key: 'proprete', label: 'Propreté' },
]

const COMMENT_FIELDS: { key: CommentKey; label: string; placeholder: string }[] = [
  { key: 'service_comment', label: 'Service', placeholder: 'Observations sur le service…' },
  { key: 'coordination_comment', label: 'Coordination', placeholder: 'Points sur la coordination…' },
  { key: 'ambiance_comment', label: 'Ambiance', placeholder: 'Ressenti sur l\'ambiance…' },
  { key: 'proprete_comment', label: 'Propreté', placeholder: 'Notes sur la propreté…' },
]

const INPUT_CLASS =
  'w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors resize-none'

// ─── Helpers ──────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score >= 4) return 'text-emerald-400'
  if (score === 3) return 'text-amber-400'
  return 'text-red-400'
}

function avgScore(debrief: Debrief): number {
  const total =
    debrief.global_score +
    debrief.service_score +
    debrief.coordination_score +
    debrief.ambiance_score +
    debrief.proprete_score
  return total / 5
}

// ─── Star selector ────────────────────────────────────────────

function StarSelector({
  score,
  onChange,
  readonly = false,
}: {
  score: number
  onChange?: (v: number) => void
  readonly?: boolean
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((v) => {
        const filled = v <= score
        return (
          <button
            key={v}
            type="button"
            disabled={readonly}
            onClick={() => onChange?.(v)}
            className={`p-0.5 transition-transform ${readonly ? 'cursor-default' : 'hover:scale-110 active:scale-95'}`}
            aria-label={`${v} étoile${v > 1 ? 's' : ''}`}
          >
            <Star
              size={22}
              className={
                filled
                  ? 'fill-[var(--primary)] text-[var(--primary)]'
                  : 'text-[rgba(255,240,220,0.2)]'
              }
            />
          </button>
        )
      })}
    </div>
  )
}

// ─── Score summary card ───────────────────────────────────────

function ScoreSummary({ debrief }: { debrief: Debrief }) {
  const avg = avgScore(debrief)
  const scoreMap: Record<ScoreKey, number> = {
    global: debrief.global_score,
    service: debrief.service_score,
    coordination: debrief.coordination_score,
    ambiance: debrief.ambiance_score,
    proprete: debrief.proprete_score,
  }

  return (
    <div className="space-y-4">
      {/* Average */}
      <div className="flex items-center justify-between px-1">
        <span className="text-sm text-[var(--muted-foreground)]">Moyenne</span>
        <span className={`text-lg font-bold ${scoreColor(Math.round(avg))}`}>
          {avg.toFixed(1)}/5
        </span>
      </div>

      {/* Per-category */}
      <div className="space-y-3">
        {SCORE_CATEGORIES.map(({ key, label }) => {
          const s = scoreMap[key]
          return (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--muted-foreground)] w-32 shrink-0">{label}</span>
              <StarSelector score={s} readonly />
              <span className={`text-sm font-semibold w-6 text-right shrink-0 ${scoreColor(s)}`}>
                {s}
              </span>
            </div>
          )
        })}
      </div>

      {/* Comments */}
      {(debrief.service_comment ||
        debrief.coordination_comment ||
        debrief.ambiance_comment ||
        debrief.proprete_comment ||
        debrief.suggestions) && (
        <div className="pt-2 border-t border-[rgba(255,240,220,0.06)] space-y-2">
          {COMMENT_FIELDS.map(({ key, label }) => {
            const comment = debrief[key]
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
      )}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────

export default function DebriefClient({ today, userId, existingDebrief }: Props) {
  const { profile } = useAuth()
  const supabase = createClient()

  const [scores, setScores] = useState<Scores>({
    global: 0,
    service: 0,
    coordination: 0,
    ambiance: 0,
    proprete: 0,
  })
  const [comments, setComments] = useState<Comments>({
    service_comment: '',
    coordination_comment: '',
    ambiance_comment: '',
    proprete_comment: '',
  })
  const [suggestions, setSuggestions] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState<Debrief | null>(existingDebrief)
  const [error, setError] = useState<string | null>(null)

  const dateLabel = new Date(today + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const dateCapitalized = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)

  const allScoresFilled = Object.values(scores).every((s) => s > 0)

  async function handleSubmit() {
    if (!allScoresFilled) {
      setError('Veuillez noter toutes les catégories.')
      return
    }
    setError(null)
    setSubmitting(true)

    const payload = {
      user_id: userId,
      date: today,
      global_score: scores.global,
      service_score: scores.service,
      coordination_score: scores.coordination,
      ambiance_score: scores.ambiance,
      proprete_score: scores.proprete,
      service_comment: comments.service_comment.trim() || null,
      coordination_comment: comments.coordination_comment.trim() || null,
      ambiance_comment: comments.ambiance_comment.trim() || null,
      proprete_comment: comments.proprete_comment.trim() || null,
      suggestions: suggestions.trim() || null,
    }

    const { data, error: insertError } = await supabase
      .from('debriefs')
      .insert(payload)
      .select()
      .single()

    setSubmitting(false)

    if (insertError) {
      setError(insertError.message)
      return
    }

    setSubmitted(data as Debrief)
  }

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Débrief de service</h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-0.5">{dateCapitalized}</p>
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {submitted ? (
            /* ── Success / Read-only view ── */
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="space-y-4"
            >
              <div className="glass-card px-5 py-5 space-y-2">
                <div className="flex items-center gap-2 mb-4">
                  <CheckCircle2 size={20} className="text-[var(--primary)]" />
                  <h2 className="text-base font-semibold">Débrief envoyé !</h2>
                </div>
                {profile && (
                  <p className="text-xs text-[var(--muted-foreground)] mb-4">
                    Soumis par <span className="font-medium text-[var(--foreground)]">{profile.name}</span>
                  </p>
                )}
                <ScoreSummary debrief={submitted} />
              </div>
            </motion.div>
          ) : (
            /* ── Form ── */
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="space-y-5"
            >
              {/* Score categories */}
              <div className="glass-card px-5 py-5 space-y-5">
                <p className="text-xs uppercase tracking-widest text-[var(--muted-foreground)]">
                  Notes
                </p>
                {SCORE_CATEGORIES.map(({ key, label }, i) => (
                  <motion.div
                    key={key}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.06 + i * 0.04 }}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-sm font-medium w-32 shrink-0">{label}</span>
                    <StarSelector
                      score={scores[key]}
                      onChange={(v) => setScores((prev) => ({ ...prev, [key]: v }))}
                    />
                    {scores[key] > 0 && (
                      <span className={`text-sm font-bold w-6 text-right shrink-0 ${scoreColor(scores[key])}`}>
                        {scores[key]}
                      </span>
                    )}
                  </motion.div>
                ))}
              </div>

              {/* Comments */}
              <div className="glass-card px-5 py-5 space-y-4">
                <p className="text-xs uppercase tracking-widest text-[var(--muted-foreground)]">
                  Commentaires <span className="normal-case">(optionnel)</span>
                </p>
                {COMMENT_FIELDS.map(({ key, label, placeholder }) => (
                  <div key={key} className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                      {label}
                    </label>
                    <textarea
                      rows={2}
                      value={comments[key]}
                      onChange={(e) =>
                        setComments((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder={placeholder}
                      className={INPUT_CLASS}
                    />
                  </div>
                ))}
              </div>

              {/* Suggestions */}
              <div className="glass-card px-5 py-5 space-y-3">
                <p className="text-xs uppercase tracking-widest text-[var(--muted-foreground)]">
                  Suggestions <span className="normal-case">(optionnel)</span>
                </p>
                <textarea
                  rows={3}
                  value={suggestions}
                  onChange={(e) => setSuggestions(e.target.value)}
                  placeholder="Idées d'amélioration, retours divers…"
                  className={INPUT_CLASS}
                />
              </div>

              {/* Error */}
              {error && (
                <p className="text-sm text-red-400 px-1">{error}</p>
              )}

              {/* Submit */}
              <button
                onClick={handleSubmit}
                disabled={submitting || !allScoresFilled}
                className="w-full py-3 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                {submitting ? 'Envoi…' : 'Soumettre le débrief'}
              </button>

              {!allScoresFilled && (
                <p className="text-xs text-center text-[var(--muted-foreground)]">
                  Notez toutes les catégories pour soumettre
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
