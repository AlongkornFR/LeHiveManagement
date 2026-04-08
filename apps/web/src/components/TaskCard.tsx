'use client'

import { motion } from 'framer-motion'
import { Bell, Check } from 'lucide-react'
import type { AnyTask } from '@/types'

const ZONE_LABELS: Record<string, string> = {
  terrasse: 'Terrasse',
  terrasse_wc: 'WC Terrasse',
  restaurant: 'Restaurant',
  bar_escaliers: 'Escaliers',
  bar_salle: 'Salle',
  bar_gaming: 'Gaming',
  bar_backbar: 'Backbar',
  bar_reserve: 'Réserve',
}

type Props = {
  task: AnyTask
  completed: boolean
  onToggle: () => void
  disabled?: boolean
  compact?: boolean
}

export default function TaskCard({ task, completed, onToggle, disabled, compact }: Props) {
  if (task.is_reminder) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card px-4 py-3 flex items-start gap-3"
      >
        <Bell size={14} className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-[var(--muted-foreground)]">{task.title}</p>
          {task.note && <p className="text-xs text-[var(--muted-foreground)]/60 mt-0.5">{task.note}</p>}
        </div>
      </motion.div>
    )
  }

  if (compact && completed) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 opacity-40">
        <Check size={12} className="text-[var(--primary)] shrink-0" />
        <span className="text-sm line-through truncate">{task.title}</span>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: completed ? 0.5 : 1, y: 0 }}
      className={`glass-card glass-card-hover px-4 py-3 flex items-start gap-3 ${disabled ? 'pointer-events-none opacity-40' : ''}`}
    >
      {/* Checkbox */}
      <motion.button
        whileTap={{ scale: 0.85 }}
        onClick={onToggle}
        disabled={disabled}
        className="mt-0.5 w-5 h-5 rounded-md border shrink-0 flex items-center justify-center transition-all duration-200"
        style={{
          borderColor: completed ? 'var(--primary)' : 'rgba(255,240,220,0.2)',
          background: completed ? 'var(--primary)' : 'transparent',
        }}
        aria-label={completed ? 'Marquer comme non fait' : 'Marquer comme fait'}
      >
        {completed && <Check size={12} color="var(--primary-foreground)" strokeWidth={3} />}
      </motion.button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className={`text-sm font-medium ${completed ? 'line-through text-[var(--muted-foreground)]' : ''}`}>
            {task.title}
          </p>
          <div className="flex items-center gap-1 shrink-0">
            {task.is_libre && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)]">
                libre
              </span>
            )}
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full zone-${task.zone}`}>
              {ZONE_LABELS[task.zone] ?? task.zone}
            </span>
          </div>
        </div>
        {task.note && !completed && (
          <p className="text-xs text-[var(--muted-foreground)] mt-1">{task.note}</p>
        )}
      </div>
    </motion.div>
  )
}
