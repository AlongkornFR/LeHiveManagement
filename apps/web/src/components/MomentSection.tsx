'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, Lock } from 'lucide-react'
import TaskCard from './TaskCard'
import type { AnyTask, Moment } from '@/types'

const MOMENT_LABELS: Record<Moment, string> = {
  ouverture: 'Ouverture',
  service: 'Service',
  fermeture: 'Fermeture',
}

type Props = {
  moment: Moment
  tasks: AnyTask[]
  completedTaskIds: Set<string>
  onToggle: (task: AnyTask, type: 'recurring' | 'one_off') => void
  locked?: boolean
  lockedMessage?: string
}

export default function MomentSection({
  moment,
  tasks,
  completedTaskIds,
  onToggle,
  locked,
  lockedMessage,
}: Props) {
  const [showCompleted, setShowCompleted] = useState(false)

  if (tasks.length === 0) return null

  const checkable = tasks.filter((t) => !t.is_reminder)
  const done = checkable.filter((t) => completedTaskIds.has(t.id))
  const total = checkable.length
  const progress = total > 0 ? (done.length / total) * 100 : 0
  const allDone = done.length === total && total > 0

  const activeTasks = tasks.filter((t) => !completedTaskIds.has(t.id))
  const completedTasks = tasks.filter((t) => completedTaskIds.has(t.id) && !t.is_reminder)

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          {locked && <Lock size={13} className="text-[var(--muted-foreground)]" />}
          <h3 className="text-sm font-semibold tracking-wide uppercase text-[var(--muted-foreground)]">
            {MOMENT_LABELS[moment]}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {/* Progress badge */}
          <span
            className="text-xs font-mono px-2 py-0.5 rounded-full transition-colors duration-300"
            style={{
              background: allDone ? 'color-mix(in srgb, var(--primary) 20%, transparent)' : 'rgba(255,240,220,0.06)',
              color: allDone ? 'var(--primary)' : 'var(--muted-foreground)',
            }}
          >
            {done.length}/{total}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      {!locked && total > 0 && (
        <div className="h-0.5 rounded-full bg-[rgba(255,240,220,0.06)] overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ background: 'var(--primary)' }}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
      )}

      {/* Locked state */}
      {locked ? (
        <div className="glass-card px-4 py-3 flex items-center gap-3 text-[var(--muted-foreground)]">
          <Lock size={14} />
          <p className="text-sm">{lockedMessage ?? 'Section verrouillée'}</p>
        </div>
      ) : (
        <>
          {/* Active tasks */}
          <div className="space-y-2">
            <AnimatePresence initial={false}>
              {activeTasks.map((task, i) => (
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ delay: i * 0.04 }}
                >
                  <TaskCard
                    task={task}
                    completed={false}
                    onToggle={() => onToggle(task, 'days' in task ? 'recurring' : 'one_off')}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Completed tasks (collapsible) */}
          {completedTasks.length > 0 && (
            <div>
              <button
                onClick={() => setShowCompleted((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors py-1"
              >
                <motion.div animate={{ rotate: showCompleted ? 180 : 0 }} transition={{ duration: 0.2 }}>
                  <ChevronDown size={12} />
                </motion.div>
                {completedTasks.length} {completedTasks.length === 1 ? 'tâche complétée' : 'tâches complétées'}
              </button>
              <AnimatePresence>
                {showCompleted && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden space-y-1"
                  >
                    {completedTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        completed
                        compact
                        onToggle={() => onToggle(task, 'days' in task ? 'recurring' : 'one_off')}
                      />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </div>
  )
}
