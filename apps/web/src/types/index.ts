export type Role = 'patron' | 'responsable' | 'staff'
export type Moment = 'ouverture' | 'service' | 'fermeture'
export type Zone =
  | 'terrasse'
  | 'terrasse_wc'
  | 'restaurant'
  | 'bar_escaliers'
  | 'bar_salle'
  | 'bar_gaming'
  | 'bar_backbar'
  | 'bar_reserve'

export type Profile = {
  id: string
  name: string
  email: string
  role: Role
  stock_domain: 'boissons' | 'vins' | null
  must_change_password: boolean
  created_at: string
}

export type Task = {
  id: string
  title: string
  note: string | null
  zone: Zone
  moment: Moment
  assigned_to: string[]
  days: string[]
  priority: number
  is_reminder: boolean
  is_libre: boolean
  created_by: string | null
  created_at: string
}

export type OneOffTask = {
  id: string
  title: string
  note: string | null
  zone: Zone
  moment: Moment
  assigned_to: string[]
  date: string
  priority: number
  is_reminder: boolean
  is_libre: boolean
  created_by: string | null
  created_at: string
}

export type AnyTask = Task | OneOffTask

export type TaskCompletion = {
  id: string
  task_id: string
  task_type: 'recurring' | 'one_off'
  shift_date: string
  completed_by: string
  moment: Moment
  completed_at: string
}

export type Reservation = {
  id: string
  name: string
  covers: number
  time: string
  date: string
  seating: 'interieur' | 'terrasse'
  type: 'diner' | 'drinks'
  source: 'instagram' | 'telephone' | 'walk-in'
  notes: string | null
  status: 'attendu' | 'arrive'
  arrived_by: string | null
  table_id: string | null
  created_by: string
  created_at: string
}

export type Message = {
  id: string
  content: string
  date: string
  created_by: string
  created_at: string
}

export type ShiftEvent = {
  id: string
  title: string
  description: string | null
  date: string
  created_by: string
  created_at: string
}

export type Schedule = {
  id: string
  user_id: string
  date: string
  start_time: string
  end_time: string
  created_by: string | null
  created_at: string
}
