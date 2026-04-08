'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Pencil, Plus, Repeat, CalendarDays, Trash2 } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import type { OneOffTask, Profile, Task } from '@/types'

// ─── Constants ────────────────────────────────────────────────

const ZONES = [
  { value: 'terrasse', label: 'Terrasse' },
  { value: 'terrasse_wc', label: 'WC Terrasse' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'bar_escaliers', label: 'Escaliers' },
  { value: 'bar_salle', label: 'Salle' },
  { value: 'bar_gaming', label: 'Gaming' },
  { value: 'bar_backbar', label: 'Backbar' },
  { value: 'bar_reserve', label: 'Réserve' },
] as const

const MOMENTS = [
  { value: 'ouverture', label: 'Ouverture' },
  { value: 'service', label: 'Service' },
  { value: 'fermeture', label: 'Fermeture' },
] as const

const DAYS = [
  { value: 'lundi', label: 'L' },
  { value: 'mardi', label: 'M' },
  { value: 'mercredi', label: 'Me' },
  { value: 'jeudi', label: 'J' },
  { value: 'vendredi', label: 'V' },
  { value: 'samedi', label: 'S' },
  { value: 'dimanche', label: 'D' },
]

const MOMENT_LABELS = { ouverture: 'Ouverture', service: 'Service', fermeture: 'Fermeture' }

const INPUT = 'w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors'

// ─── Form state ───────────────────────────────────────────────
type TaskType = 'recurring' | 'oneoff'

type FormState = {
  title: string
  note: string
  zone: string
  moment: 'ouverture' | 'service' | 'fermeture'
  priority: number
  is_reminder: boolean
  is_libre: boolean
  assigned_to: string[]
  // recurring only
  days: string[]
  // one-off only
  date: string
}

const EMPTY_FORM = (today: string): FormState => ({
  title: '',
  note: '',
  zone: 'terrasse',
  moment: 'ouverture',
  priority: 3,
  is_reminder: false,
  is_libre: false,
  assigned_to: [],
  days: ['mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  date: today,
})

// ─── Props ────────────────────────────────────────────────────
type Props = {
  today: string
  allTasks: Task[]
  allOneOffTasks: OneOffTask[]
  profiles: Pick<Profile, 'id' | 'name' | 'role'>[]
  currentUserId: string
}

// ─── Component ────────────────────────────────────────────────
export default function AdminView({ today, allTasks: initialTasks, allOneOffTasks: initialOneOff, profiles, currentUserId }: Props) {
  const router = useRouter()
  const supabase = createClient()

  const [tab, setTab] = useState<'recurring' | 'oneoff'>('recurring')
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [oneOffTasks, setOneOffTasks] = useState<OneOffTask[]>(initialOneOff)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [taskType, setTaskType] = useState<TaskType>('recurring')
  const [editTarget, setEditTarget] = useState<Task | OneOffTask | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM(today))
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  // ── Group recurring tasks by moment ──
  const tasksByMoment = {
    ouverture: tasks.filter((t) => t.moment === 'ouverture'),
    service: tasks.filter((t) => t.moment === 'service'),
    fermeture: tasks.filter((t) => t.moment === 'fermeture'),
  }

  // ── Group one-off by date ──
  const oneOffByDate = oneOffTasks.reduce<Record<string, OneOffTask[]>>((acc, t) => {
    if (!acc[t.date]) acc[t.date] = []
    acc[t.date].push(t)
    return acc
  }, {})

  // ── Open form ──
  function openCreate(type: TaskType) {
    setTaskType(type)
    setEditTarget(null)
    setForm(EMPTY_FORM(today))
    setDeleteConfirm(false)
    setSheetOpen(true)
  }

  function openEdit(task: Task | OneOffTask, type: TaskType) {
    setTaskType(type)
    setEditTarget(task)
    setDeleteConfirm(false)
    setForm({
      title: task.title,
      note: task.note ?? '',
      zone: task.zone,
      moment: task.moment,
      priority: task.priority,
      is_reminder: task.is_reminder,
      is_libre: task.is_libre,
      assigned_to: task.assigned_to,
      days: type === 'recurring' ? (task as Task).days : EMPTY_FORM(today).days,
      date: type === 'oneoff' ? (task as OneOffTask).date : today,
    })
    setSheetOpen(true)
  }

  // ── Save ──
  async function handleSave() {
    if (!form.title.trim()) return
    setSaving(true)

    const base = {
      title: form.title.trim(),
      note: form.note.trim() || null,
      zone: form.zone,
      moment: form.moment,
      priority: form.priority,
      is_reminder: form.is_reminder,
      is_libre: form.is_libre,
      assigned_to: form.assigned_to,
    }

    if (taskType === 'recurring') {
      const payload = { ...base, days: form.days, created_by: currentUserId }
      if (editTarget) {
        await supabase.from('tasks').update(payload).eq('id', editTarget.id)
        setTasks((prev) => prev.map((t) => t.id === editTarget.id ? { ...t, ...payload } as Task : t))
      } else {
        const { data } = await supabase.from('tasks').insert(payload).select().single()
        if (data) setTasks((prev) => [...prev, data as Task])
      }
    } else {
      const payload = { ...base, date: form.date, created_by: currentUserId }
      if (editTarget) {
        await supabase.from('one_off_tasks').update(payload).eq('id', editTarget.id)
        setOneOffTasks((prev) => prev.map((t) => t.id === editTarget.id ? { ...t, ...payload } as OneOffTask : t))
      } else {
        const { data } = await supabase.from('one_off_tasks').insert(payload).select().single()
        if (data) setOneOffTasks((prev) => [...prev, data as OneOffTask])
      }
    }

    setSaving(false)
    setSheetOpen(false)
    router.refresh()
  }

  // ── Delete ──
  async function handleDelete() {
    if (!editTarget) return
    if (taskType === 'recurring') {
      await supabase.from('tasks').delete().eq('id', editTarget.id)
      setTasks((prev) => prev.filter((t) => t.id !== editTarget.id))
    } else {
      await supabase.from('one_off_tasks').delete().eq('id', editTarget.id)
      setOneOffTasks((prev) => prev.filter((t) => t.id !== editTarget.id))
    }
    setSheetOpen(false)
    router.refresh()
  }

  // ── Toggle assigned_to ──
  function toggleAssign(id: string) {
    setForm((f) => ({
      ...f,
      assigned_to: f.assigned_to.includes(id)
        ? f.assigned_to.filter((x) => x !== id)
        : [...f.assigned_to, id],
    }))
  }

  const staffProfiles = profiles.filter((p) => p.role !== 'patron')

  return (
    <>
      <div className="space-y-5">
        {/* Tab bar */}
        <div className="flex gap-2 p-1 rounded-xl bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
          <button
            onClick={() => setTab('recurring')}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
            style={tab === 'recurring' ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { color: 'var(--muted-foreground)' }}
          >
            <Repeat size={11} /> Récurrentes
          </button>
          <button
            onClick={() => setTab('oneoff')}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
            style={tab === 'oneoff' ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { color: 'var(--muted-foreground)' }}
          >
            <CalendarDays size={11} /> Ponctuelles
          </button>
        </div>

        {/* ── Recurring tasks ── */}
        {tab === 'recurring' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--muted-foreground)]">{tasks.length} tâche{tasks.length !== 1 ? 's' : ''} récurrente{tasks.length !== 1 ? 's' : ''}</p>
              <button
                onClick={() => openCreate('recurring')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                <Plus size={13} /> Ajouter
              </button>
            </div>

            {(['ouverture', 'service', 'fermeture'] as const).map((moment) => {
              const momentTasks = tasksByMoment[moment]
              if (!momentTasks.length) return null
              return (
                <div key={moment} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--muted-foreground)] px-1">
                    {MOMENT_LABELS[moment]}
                  </h3>
                  <AnimatePresence initial={false}>
                    {momentTasks.map((t) => (
                      <motion.div key={t.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
                        <button
                          onClick={() => openEdit(t, 'recurring')}
                          className="w-full glass-card glass-card-hover px-4 py-3 text-left flex items-start justify-between gap-3"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{t.title}</p>
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full zone-${t.zone}`}>{ZONES.find((z) => z.value === t.zone)?.label}</span>
                              <span className="text-[10px] text-[var(--muted-foreground)]">
                                {t.days.map((d) => DAYS.find((x) => x.value === d)?.label).join(' ')}
                              </span>
                              {t.is_reminder && <span className="text-[10px] text-[var(--muted-foreground)]">🔔</span>}
                              {t.is_libre && <span className="text-[10px] text-[var(--muted-foreground)]">libre</span>}
                            </div>
                          </div>
                          <Pencil size={13} className="text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )
            })}

            {tasks.length === 0 && (
              <div className="glass-card px-4 py-8 text-center">
                <p className="text-sm text-[var(--muted-foreground)]">Aucune tâche récurrente</p>
              </div>
            )}
          </div>
        )}

        {/* ── One-off tasks ── */}
        {tab === 'oneoff' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--muted-foreground)]">{oneOffTasks.length} tâche{oneOffTasks.length !== 1 ? 's' : ''} ponctuelle{oneOffTasks.length !== 1 ? 's' : ''}</p>
              <button
                onClick={() => openCreate('oneoff')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                <Plus size={13} /> Ajouter
              </button>
            </div>

            {Object.keys(oneOffByDate).length === 0 ? (
              <div className="glass-card px-4 py-8 text-center">
                <p className="text-sm text-[var(--muted-foreground)]">Aucune tâche ponctuelle à venir</p>
              </div>
            ) : (
              Object.entries(oneOffByDate).map(([date, dateTasks]) => {
                const dateLabel = new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
                const isToday = date === today
                return (
                  <div key={date} className="space-y-2">
                    <h3 className="text-xs font-semibold capitalize px-1" style={{ color: isToday ? 'var(--primary)' : 'var(--muted-foreground)' }}>
                      {dateLabel}{isToday && ' · Aujourd\'hui'}
                    </h3>
                    {dateTasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => openEdit(t, 'oneoff')}
                        className="w-full glass-card glass-card-hover px-4 py-3 text-left flex items-start justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{t.title}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full zone-${t.zone}`}>{ZONES.find((z) => z.value === t.zone)?.label}</span>
                            <span className="text-[10px] text-[var(--muted-foreground)] capitalize">{t.moment}</span>
                          </div>
                        </div>
                        <Pencil size={13} className="text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                      </button>
                    ))}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>

      {/* ── Sheet: Create / Edit task ── */}
      <Sheet open={sheetOpen} onOpenChange={(o) => { if (!o) setSheetOpen(false) }}>
        <SheetContent side="bottom" className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[92dvh] overflow-y-auto" style={{ background: 'var(--popover)' }}>
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left flex items-center gap-2">
              {taskType === 'recurring' ? <Repeat size={15} /> : <CalendarDays size={15} />}
              {editTarget ? 'Modifier la tâche' : taskType === 'recurring' ? 'Nouvelle tâche récurrente' : 'Nouvelle tâche ponctuelle'}
            </SheetTitle>
          </SheetHeader>

          <div className="space-y-4 pb-8">
            {/* Title */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Titre</label>
              <input type="text" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Setup terrasse…" className={INPUT} autoFocus />
            </div>

            {/* Note */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Note (optionnel)</label>
              <input type="text" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Précisions…" className={INPUT} />
            </div>

            {/* Moment */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Moment</label>
              <div className="grid grid-cols-3 gap-2">
                {MOMENTS.map(({ value, label }) => (
                  <button key={value} onClick={() => setForm((f) => ({ ...f, moment: value }))}
                    className="py-2 rounded-xl text-sm font-medium transition-all"
                    style={form.moment === value ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                  >{label}</button>
                ))}
              </div>
            </div>

            {/* Zone */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Zone</label>
              <div className="grid grid-cols-2 gap-2">
                {ZONES.map(({ value, label }) => (
                  <button key={value} onClick={() => setForm((f) => ({ ...f, zone: value }))}
                    className="py-2 rounded-xl text-xs font-medium transition-all"
                    style={form.zone === value ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                  >{label}</button>
                ))}
              </div>
            </div>

            {/* Days (recurring only) */}
            {taskType === 'recurring' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Jours</label>
                <div className="flex gap-1.5">
                  {DAYS.map(({ value, label }) => (
                    <button key={value}
                      onClick={() => setForm((f) => ({ ...f, days: f.days.includes(value) ? f.days.filter((d) => d !== value) : [...f.days, value] }))}
                      className="flex-1 py-2 rounded-xl text-xs font-bold transition-all"
                      style={form.days.includes(value) ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                    >{label}</button>
                  ))}
                </div>
              </div>
            )}

            {/* Date (one-off only) */}
            {taskType === 'oneoff' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Date</label>
                <input type="date" value={form.date} min={today} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={INPUT} />
              </div>
            )}

            {/* Priority */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">Priorité</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((p) => (
                  <button key={p} onClick={() => setForm((f) => ({ ...f, priority: p }))}
                    className="flex-1 py-2 rounded-xl text-xs font-bold transition-all"
                    style={form.priority === p ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                  >{p}</button>
                ))}
              </div>
            </div>

            {/* Assigned to */}
            {staffProfiles.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide">
                  Assigné à <span className="normal-case">(vide = tout le monde)</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {staffProfiles.map((p) => (
                    <button key={p.id} onClick={() => toggleAssign(p.id)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                      style={form.assigned_to.includes(p.id) ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                    >{p.name}</button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggles */}
            <div className="flex gap-2">
              {[
                { key: 'is_reminder', label: '🔔 Rappel' },
                { key: 'is_libre', label: '✌ Libre' },
              ].map(({ key, label }) => (
                <button key={key}
                  onClick={() => setForm((f) => ({ ...f, [key]: !(f as any)[key] }))}
                  className="flex-1 py-2 rounded-xl text-xs font-medium transition-all"
                  style={(form as any)[key] ? { background: 'var(--primary)', color: 'var(--primary-foreground)' } : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }}
                >{label}</button>
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              {editTarget && (
                <button
                  onClick={() => deleteConfirm ? handleDelete() : setDeleteConfirm(true)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
                  style={deleteConfirm ? { background: 'rgba(224,82,82,0.3)', color: '#E05252' } : { background: 'rgba(224,82,82,0.1)', color: '#E05252' }}
                >
                  <Trash2 size={13} />
                  {deleteConfirm ? 'Confirmer' : 'Supprimer'}
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !form.title.trim() || (taskType === 'recurring' && form.days.length === 0)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40 transition-opacity"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                {saving ? 'Enregistrement…' : editTarget ? 'Modifier' : 'Créer la tâche'}
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
