-- ============================================================
-- Profiles — extends auth.users with Le Hive specific fields
-- ============================================================

create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text not null,
  email text not null,
  role text not null check (role in ('patron', 'responsable', 'staff')),
  stock_domain text check (stock_domain in ('boissons', 'vins') or stock_domain is null),
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''), new.email, coalesce(new.raw_user_meta_data->>'role', 'staff'));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;

-- Everyone can read all profiles (needed for names in UI)
create policy "profiles_select_all"
  on public.profiles for select
  using (true);

-- Patrons can insert/update/delete
create policy "profiles_insert_patron"
  on public.profiles for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "profiles_update_patron"
  on public.profiles for update
  using (
    -- Patron can update anyone, user can update own (for password change flag)
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
    or id = auth.uid()
  );

create policy "profiles_delete_patron"
  on public.profiles for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );
-- ============================================================
-- Tasks — recurring daily checklists
-- ============================================================

create table public.tasks (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  note text,
  zone text not null check (zone in (
    'terrasse', 'terrasse_wc', 'restaurant',
    'bar_escaliers', 'bar_salle', 'bar_gaming', 'bar_backbar', 'bar_reserve'
  )),
  moment text not null check (moment in ('ouverture', 'service', 'fermeture')),
  assigned_to uuid[] not null default '{}',
  days text[] not null default '{}',
  priority int not null default 3 check (priority between 1 and 5),
  is_reminder boolean not null default false,
  is_libre boolean not null default false,
  created_by uuid references public.profiles,
  created_at timestamptz not null default now()
);

-- RLS
alter table public.tasks enable row level security;

-- Everyone can read tasks (filtering by assignment happens in app)
create policy "tasks_select_all"
  on public.tasks for select
  using (true);

-- Only patrons can create/update/delete
create policy "tasks_insert_patron"
  on public.tasks for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "tasks_update_patron"
  on public.tasks for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "tasks_delete_patron"
  on public.tasks for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- ============================================================
-- One-off Tasks — specific date tasks
-- ============================================================

create table public.one_off_tasks (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  note text,
  zone text not null check (zone in (
    'terrasse', 'terrasse_wc', 'restaurant',
    'bar_escaliers', 'bar_salle', 'bar_gaming', 'bar_backbar', 'bar_reserve'
  )),
  moment text not null check (moment in ('ouverture', 'service', 'fermeture')),
  assigned_to uuid[] not null default '{}',
  date date not null,
  priority int not null default 3 check (priority between 1 and 5),
  is_reminder boolean not null default false,
  is_libre boolean not null default false,
  created_by uuid references public.profiles,
  created_at timestamptz not null default now()
);

alter table public.one_off_tasks enable row level security;

create policy "one_off_tasks_select_all"
  on public.one_off_tasks for select
  using (true);

create policy "one_off_tasks_insert_patron"
  on public.one_off_tasks for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "one_off_tasks_update_patron"
  on public.one_off_tasks for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "one_off_tasks_delete_patron"
  on public.one_off_tasks for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );
-- ============================================================
-- Task Completions — tracks who completed what task on which shift
-- ============================================================

create table public.task_completions (
  id uuid default gen_random_uuid() primary key,
  task_id uuid not null,
  task_type text not null check (task_type in ('recurring', 'one_off')),
  shift_date date not null,
  completed_by uuid references public.profiles not null,
  moment text not null check (moment in ('ouverture', 'service', 'fermeture')),
  completed_at timestamptz not null default now(),
  unique (task_id, shift_date, completed_by)
);

alter table public.task_completions enable row level security;

-- Everyone can read completions (needed for progress tracking)
create policy "task_completions_select_all"
  on public.task_completions for select
  using (true);

-- Authenticated users can insert their own completions
create policy "task_completions_insert_own"
  on public.task_completions for insert
  with check (completed_by = auth.uid());

-- Users can delete their own completions (uncheck)
create policy "task_completions_delete_own"
  on public.task_completions for delete
  using (completed_by = auth.uid());

-- Enable realtime for task_completions
alter publication supabase_realtime add table public.task_completions;
-- ============================================================
-- Schedules — staff work shifts
-- ============================================================

create table public.schedules (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles not null,
  date date not null,
  start_time time not null,
  end_time time not null,
  created_by uuid references public.profiles,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.schedules enable row level security;

-- Everyone can read all schedules
create policy "schedules_select_all"
  on public.schedules for select
  using (true);

-- Only patrons can manage schedules
create policy "schedules_insert_patron"
  on public.schedules for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "schedules_update_patron"
  on public.schedules for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "schedules_delete_patron"
  on public.schedules for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );
-- ============================================================
-- Reservations — bookings for the venue
-- ============================================================

create table public.reservations (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  covers int not null check (covers > 0),
  time time not null,
  date date not null,
  seating text not null check (seating in ('interieur', 'terrasse')),
  type text not null check (type in ('diner', 'drinks')),
  source text not null check (source in ('instagram', 'telephone', 'walk-in')),
  notes text,
  status text not null default 'attendu' check (status in ('attendu', 'arrive')),
  arrived_by uuid references public.profiles,
  created_by uuid references public.profiles not null,
  created_at timestamptz not null default now()
);

alter table public.reservations enable row level security;

-- All authenticated users can CRUD reservations
create policy "reservations_select_all"
  on public.reservations for select
  using (true);

create policy "reservations_insert_all"
  on public.reservations for insert
  with check (auth.uid() is not null);

create policy "reservations_update_all"
  on public.reservations for update
  using (auth.uid() is not null);

create policy "reservations_delete_all"
  on public.reservations for delete
  using (auth.uid() is not null);

-- Enable realtime for reservations
alter publication supabase_realtime add table public.reservations;
-- ============================================================
-- Messages — management messages displayed in "Ce Soir"
-- ============================================================

create table public.messages (
  id uuid default gen_random_uuid() primary key,
  content text not null,
  date date not null,
  created_by uuid references public.profiles not null,
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

-- Everyone can read messages
create policy "messages_select_all"
  on public.messages for select
  using (true);

-- Only patrons can create/update/delete
create policy "messages_insert_patron"
  on public.messages for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "messages_update_patron"
  on public.messages for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "messages_delete_patron"
  on public.messages for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- Enable realtime for messages
alter publication supabase_realtime add table public.messages;
-- ============================================================
-- Debriefs — structured end-of-shift feedback
-- ============================================================

create table public.debriefs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles not null,
  date date not null,
  global_score int not null check (global_score between 1 and 5),
  service_score int not null check (service_score between 1 and 5),
  coordination_score int not null check (coordination_score between 1 and 5),
  ambiance_score int not null check (ambiance_score between 1 and 5),
  proprete_score int not null check (proprete_score between 1 and 5),
  service_comment text,
  coordination_comment text,
  ambiance_comment text,
  proprete_comment text,
  suggestions text,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.debriefs enable row level security;

-- Staff can insert their own debrief
create policy "debriefs_insert_own"
  on public.debriefs for insert
  with check (user_id = auth.uid());

-- Staff can read their own, patrons and responsables can read all
create policy "debriefs_select"
  on public.debriefs for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and role in ('patron', 'responsable')
    )
  );
-- ============================================================
-- Events — tonight's activity/event displayed in "Ce Soir"
-- ============================================================

create table public.events (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  description text,
  date date not null,
  created_by uuid references public.profiles not null,
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;

create policy "events_select_all"
  on public.events for select
  using (true);

create policy "events_insert_patron"
  on public.events for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "events_update_patron"
  on public.events for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "events_delete_patron"
  on public.events for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );
-- ============================================================
-- Availability Requests — staff signals unavailability
-- ============================================================

create table public.availability_requests (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles not null,
  date date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'refused')),
  created_at timestamptz not null default now()
);

alter table public.availability_requests enable row level security;

-- Staff can insert their own requests
create policy "availability_requests_insert_own"
  on public.availability_requests for insert
  with check (user_id = auth.uid());

-- Staff can read their own, patrons can read all
create policy "availability_requests_select"
  on public.availability_requests for select
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- Patrons can update (accept/refuse)
create policy "availability_requests_update_patron"
  on public.availability_requests for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- ============================================================
-- Discount Requests — staff family/friends discount invites
-- ============================================================

create table public.discount_requests (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles not null,
  guest_name text not null,
  date date not null,
  guest_count int not null default 1 check (guest_count > 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'refused')),
  patron_note text,
  created_at timestamptz not null default now()
);

alter table public.discount_requests enable row level security;

create policy "discount_requests_insert_own"
  on public.discount_requests for insert
  with check (user_id = auth.uid());

create policy "discount_requests_select"
  on public.discount_requests for select
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "discount_requests_update_patron"
  on public.discount_requests for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- ============================================================
-- Settings — configurable app settings (e.g. discount frequency)
-- ============================================================

create table public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;

create policy "settings_select_all"
  on public.settings for select
  using (true);

create policy "settings_upsert_patron"
  on public.settings for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

create policy "settings_update_patron"
  on public.settings for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
  );

-- Default settings
insert into public.settings (key, value) values
  ('discount_frequency', 'monthly'),
  ('discount_max_per_period', '1');
-- ============================================================
-- Push Subscriptions — web push notification endpoints
-- ============================================================

create table public.push_subscriptions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles not null,
  endpoint text not null,
  keys jsonb not null, -- { p256dh, auth }
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

-- Users can manage their own subscriptions
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  with check (user_id = auth.uid());

create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  using (user_id = auth.uid());

create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  using (user_id = auth.uid());

-- Service role can read all (for sending notifications server-side)
-- This is handled by using service_role key in the API route
-- ============================================================
-- Venue Tables — Le Hive floor plan
-- ============================================================

create table public.venue_tables (
  id text primary key, -- e.g. '400', '210', '50'
  zone text not null check (zone in ('restaurant', 'terrasse', 'terrasse_couverte', 'bar')),
  capacity int not null check (capacity > 0),
  max_capacity int not null check (max_capacity >= capacity),
  table_type text not null default 'standard' check (table_type in ('standard', 'high', 'round')),
  sort_order int not null default 0
);

alter table public.venue_tables enable row level security;
create policy "venue_tables_select_all" on public.venue_tables for select using (true);
create policy "venue_tables_manage_patron" on public.venue_tables for all using (
  exists (select 1 from public.profiles where id = auth.uid() and role = 'patron')
);

-- Add table assignment to reservations
alter table public.reservations add column table_id text references public.venue_tables;

-- ============================================================
-- Seed: Le Hive floor plan
-- ============================================================

-- Restaurant
insert into public.venue_tables (id, zone, capacity, max_capacity, table_type, sort_order) values
  ('400', 'restaurant', 4, 6, 'standard', 1),
  ('410', 'restaurant', 8, 10, 'standard', 2),
  ('420', 'restaurant', 8, 10, 'standard', 3),
  ('430', 'restaurant', 2, 2, 'standard', 4),
  ('440', 'restaurant', 4, 4, 'standard', 5),
  ('450', 'restaurant', 4, 4, 'standard', 6),
  ('460', 'restaurant', 4, 5, 'standard', 7),
  ('470', 'restaurant', 6, 8, 'standard', 8),
  ('480', 'restaurant', 4, 5, 'standard', 9),
  ('490', 'restaurant', 6, 6, 'standard', 10);

-- Terrasse
insert into public.venue_tables (id, zone, capacity, max_capacity, table_type, sort_order) values
  ('200', 'terrasse', 8, 8, 'high', 1),
  ('210', 'terrasse', 8, 8, 'high', 2),
  ('220', 'terrasse', 8, 8, 'high', 3),
  ('230', 'terrasse', 8, 8, 'round', 4),
  ('240', 'terrasse', 4, 4, 'high', 5),
  ('250', 'terrasse', 2, 2, 'high', 6),
  ('100', 'terrasse', 2, 2, 'standard', 7),
  ('110', 'terrasse', 4, 4, 'standard', 8),
  ('120', 'terrasse', 4, 4, 'standard', 9),
  ('130', 'terrasse', 4, 4, 'standard', 10),
  ('140', 'terrasse', 4, 4, 'standard', 11),
  ('150', 'terrasse', 2, 2, 'standard', 12),
  ('160', 'terrasse', 2, 2, 'standard', 13);

-- Terrasse couverte (non-fumeur)
insert into public.venue_tables (id, zone, capacity, max_capacity, table_type, sort_order) values
  ('300', 'terrasse_couverte', 2, 2, 'high', 1),
  ('310', 'terrasse_couverte', 2, 2, 'high', 2),
  ('320', 'terrasse_couverte', 2, 2, 'standard', 3),
  ('330', 'terrasse_couverte', 2, 2, 'standard', 4),
  ('340', 'terrasse_couverte', 2, 2, 'standard', 5);

-- Bar
insert into public.venue_tables (id, zone, capacity, max_capacity, table_type, sort_order) values
  ('50', 'bar', 6, 6, 'standard', 1),
  ('60', 'bar', 6, 6, 'standard', 2),
  ('70', 'bar', 6, 6, 'standard', 3),
  ('80', 'bar', 4, 4, 'standard', 4),
  ('90', 'bar', 4, 4, 'standard', 5);
-- ============================================================
-- Stock Products — individual bottles/items
-- ============================================================

create table public.stock_products (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  category text not null check (category in ('spiritueux', 'bieres', 'vins', 'softs', 'autres')),
  domain text not null check (domain in ('boissons', 'vins')),
  unit text not null default 'bouteille',
  current_stock numeric(6,2) not null default 0,
  min_stock numeric(6,2) not null default 1,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.stock_products enable row level security;

-- Everyone can read stock
create policy "stock_products_select_all" on public.stock_products for select using (true);

-- Patrons can manage products
create policy "stock_products_manage_patron" on public.stock_products for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'patron'));
create policy "stock_products_update_patron" on public.stock_products for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'patron'));
create policy "stock_products_delete_patron" on public.stock_products for delete
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'patron'));

-- Responsables can update stock levels (for their domain)
create policy "stock_products_update_responsable" on public.stock_products for update
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'responsable'
      and stock_domain = (select domain from public.stock_products sp where sp.id = stock_products.id)
    )
  );

-- ============================================================
-- Stock Movements — tracks every change (opened bottle, inventory count, etc.)
-- ============================================================

create table public.stock_movements (
  id uuid default gen_random_uuid() primary key,
  product_id uuid references public.stock_products not null,
  type text not null check (type in ('opened', 'inventory', 'received', 'adjustment')),
  quantity numeric(6,2) not null, -- negative for consumption, positive for receiving
  level numeric(3,2), -- bottle level for inventory (0.25, 0.5, 0.75, 1.0)
  note text,
  created_by uuid references public.profiles not null,
  created_at timestamptz not null default now()
);

alter table public.stock_movements enable row level security;

-- Everyone can read movements
create policy "stock_movements_select_all" on public.stock_movements for select using (true);

-- All authenticated users can log movements (staff opens bottles too)
create policy "stock_movements_insert_all" on public.stock_movements for insert
  with check (auth.uid() is not null);
-- ============================================================
-- Stock Orders — shopping list for France Boissons
-- ============================================================

create table public.stock_orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.stock_products not null,
  quantity_needed numeric(6,2),
  status text not null default 'pending' check (status in ('pending', 'ordered', 'received')),
  delivery_date date,
  created_by uuid references public.profiles not null,
  created_at timestamptz not null default now()
);

alter table public.stock_orders enable row level security;
create policy "stock_orders_select_all" on public.stock_orders for select using (true);
create policy "stock_orders_insert_manager" on public.stock_orders for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and role in ('patron', 'responsable')));
create policy "stock_orders_update_manager" on public.stock_orders for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('patron', 'responsable')));
create policy "stock_orders_delete_manager" on public.stock_orders for delete
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('patron', 'responsable')));

-- ============================================================
-- Stock Alerts — staff flags something as low during service
-- ============================================================

create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.stock_products not null,
  message text,
  created_by uuid references public.profiles not null,
  acknowledged boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.stock_alerts enable row level security;
create policy "stock_alerts_select_all" on public.stock_alerts for select using (true);
create policy "stock_alerts_insert_all" on public.stock_alerts for insert
  with check (auth.uid() is not null);
create policy "stock_alerts_update_manager" on public.stock_alerts for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('patron', 'responsable')));
-- Add product details columns
alter table public.stock_products add column bottle_size text;
alter table public.stock_products add column cost_price numeric(8,2);
alter table public.stock_products add column supplier text;

-- Fix outdated category constraint
alter table public.stock_products drop constraint if exists stock_products_category_check;
alter table public.stock_products add constraint stock_products_category_check
  check (category in ('spiritueux', 'sirops_cocktails', 'bieres', 'vins', 'champagnes', 'softs', 'consommables'));
