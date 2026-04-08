-- Fix all FK constraints referencing profiles to handle deletion gracefully.
-- Strategy:
--   created_by / arrived_by  → SET NULL  (keep the content, lose attribution)
--   user_id / completed_by   → CASCADE   (delete the user's own data with them)

-- ── tasks ──────────────────────────────────────────────────────────────────
alter table public.tasks
  drop constraint if exists tasks_created_by_fkey,
  add constraint tasks_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── one_off_tasks ───────────────────────────────────────────────────────────
alter table public.one_off_tasks
  drop constraint if exists one_off_tasks_created_by_fkey,
  add constraint one_off_tasks_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── task_completions ────────────────────────────────────────────────────────
alter table public.task_completions
  drop constraint if exists task_completions_completed_by_fkey,
  add constraint task_completions_completed_by_fkey
    foreign key (completed_by) references public.profiles(id) on delete cascade;

-- ── schedules ───────────────────────────────────────────────────────────────
alter table public.schedules
  drop constraint if exists schedules_user_id_fkey,
  add constraint schedules_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.schedules
  drop constraint if exists schedules_created_by_fkey,
  add constraint schedules_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── reservations ─────────────────────────────────────────────────────────────
-- Allow created_by to be null so we can set null on delete
alter table public.reservations alter column created_by drop not null;

alter table public.reservations
  drop constraint if exists reservations_arrived_by_fkey,
  add constraint reservations_arrived_by_fkey
    foreign key (arrived_by) references public.profiles(id) on delete set null;

alter table public.reservations
  drop constraint if exists reservations_created_by_fkey,
  add constraint reservations_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── messages ─────────────────────────────────────────────────────────────────
alter table public.messages alter column created_by drop not null;

alter table public.messages
  drop constraint if exists messages_created_by_fkey,
  add constraint messages_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── debriefs ─────────────────────────────────────────────────────────────────
alter table public.debriefs
  drop constraint if exists debriefs_user_id_fkey,
  add constraint debriefs_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

-- ── events ───────────────────────────────────────────────────────────────────
alter table public.events alter column created_by drop not null;

alter table public.events
  drop constraint if exists events_created_by_fkey,
  add constraint events_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── availability_requests ────────────────────────────────────────────────────
alter table public.availability_requests
  drop constraint if exists availability_requests_user_id_fkey,
  add constraint availability_requests_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

-- ── push_subscriptions ───────────────────────────────────────────────────────
alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_user_id_fkey,
  add constraint push_subscriptions_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

-- ── stock_movements ──────────────────────────────────────────────────────────
alter table public.stock_movements alter column created_by drop not null;

alter table public.stock_movements
  drop constraint if exists stock_movements_created_by_fkey,
  add constraint stock_movements_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── stock_orders ─────────────────────────────────────────────────────────────
alter table public.stock_orders alter column created_by drop not null;

alter table public.stock_orders
  drop constraint if exists stock_orders_created_by_fkey,
  add constraint stock_orders_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- ── stock_alerts ─────────────────────────────────────────────────────────────
alter table public.stock_alerts alter column created_by drop not null;

alter table public.stock_alerts
  drop constraint if exists stock_alerts_created_by_fkey,
  add constraint stock_alerts_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;
