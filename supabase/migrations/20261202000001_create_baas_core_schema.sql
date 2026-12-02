-- Baas Core Schema (Customer-side + Marketplace Foundation)
-- Applied to Supabase project wtqiciatreddlwwjdgrk

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  home_address text,
  avatar_url text,
  role text not null default 'customer' check (role in ('customer', 'worker', 'admin')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', null),
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone', null),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  icon_name text,
  base_hourly_rate_lkr numeric(10, 2) not null check (base_hourly_rate_lkr > 0),
  supports_half_hour boolean not null default true,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.service_categories enable row level security;

create table if not exists public.workers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  hourly_rate_lkr numeric(10, 2) not null check (hourly_rate_lkr > 0),
  rating numeric(3, 2) not null default 5.00 check (rating >= 0 and rating <= 5),
  completed_jobs integer not null default 0 check (completed_jobs >= 0),
  distance_km numeric(5, 2) not null default 2.00 check (distance_km >= 0),
  location_area text not null,
  phone text,
  avatar_url text,
  is_verified boolean not null default true,
  is_available boolean not null default true,
  bio text not null,
  portfolio_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workers_category_id_idx on public.workers (category_id);
create index if not exists workers_user_id_idx on public.workers (user_id);
create index if not exists workers_available_rating_idx on public.workers (is_available, rating desc);

alter table public.workers enable row level security;

create or replace trigger workers_set_updated_at
  before update on public.workers
  for each row execute function public.set_updated_at();

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  worker_id uuid references public.workers(id) on delete set null,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  booking_type text not null default 'direct' check (booking_type in ('direct', 'public_post')),
  title text not null,
  description text not null,
  address text not null,
  area text,
  status text not null default 'open' check (
    status in ('open', 'pending_approval', 'accepted', 'in_progress', 'awaiting_completion', 'completed', 'cancelled')
  ),
  scheduled_for timestamptz,
  arrived_at timestamptz,
  completed_at timestamptz,
  hourly_rate_lkr numeric(10, 2) not null check (hourly_rate_lkr > 0),
  supports_half_hour boolean not null default true,
  upfront_requested_lkr numeric(10, 2) not null default 0 check (upfront_requested_lkr >= 0),
  total_amount_lkr numeric(10, 2) check (total_amount_lkr >= 0),
  payment_method text check (payment_method in ('stripe', 'cash')),
  payment_status text not null default 'unpaid' check (
    payment_status in ('unpaid', 'upfront_paid', 'paid', 'cash_deposited')
  ),
  stripe_payment_intent_id text,
  cash_deposit_receipt_url text,
  customer_marked_done boolean not null default false,
  worker_marked_done boolean not null default false,
  photo_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jobs_customer_id_idx on public.jobs (customer_id);
create index if not exists jobs_worker_id_idx on public.jobs (worker_id);
create index if not exists jobs_category_id_idx on public.jobs (category_id);
create index if not exists jobs_status_created_idx on public.jobs (status, created_at desc);

alter table public.jobs enable row level security;

create or replace trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

create table if not exists public.job_approvals (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  worker_id uuid not null references public.workers(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  proposed_hourly_rate_lkr numeric(10, 2) not null check (proposed_hourly_rate_lkr > 0),
  upfront_material_amount_lkr numeric(10, 2) not null default 0 check (upfront_material_amount_lkr >= 0),
  upfront_material_reason text,
  estimated_hours numeric(4, 1) check (estimated_hours > 0),
  notes text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'superseded')),
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists job_approvals_job_id_idx on public.job_approvals (job_id);
create index if not exists job_approvals_worker_id_idx on public.job_approvals (worker_id);
create index if not exists job_approvals_customer_id_idx on public.job_approvals (customer_id);

alter table public.job_approvals enable row level security;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'worker', 'system')),
  message_type text not null default 'text' check (
    message_type in ('text', 'image', 'approval_card', 'status_update')
  ),
  body text,
  media_url text,
  approval_id uuid references public.job_approvals(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists messages_job_created_idx on public.messages (job_id, created_at asc);
create index if not exists messages_sender_id_idx on public.messages (sender_id);
create index if not exists messages_approval_id_idx on public.messages (approval_id);

alter table public.messages enable row level security;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.jobs(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  worker_id uuid not null references public.workers(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  tip_lkr numeric(10, 2) not null default 0 check (tip_lkr >= 0),
  created_at timestamptz not null default now()
);

create index if not exists reviews_worker_id_idx on public.reviews (worker_id);
create index if not exists reviews_customer_id_idx on public.reviews (customer_id);

alter table public.reviews enable row level security;

-- RLS Policies
create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Anyone can view active service categories"
  on public.service_categories for select to anon, authenticated
  using (is_active = true);

create policy "Anyone can view verified workers"
  on public.workers for select to anon, authenticated
  using (true);

create policy "Workers can update their own profile"
  on public.workers for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Customers can view their own jobs"
  on public.jobs for select to authenticated
  using ((select auth.uid()) = customer_id);

create policy "Assigned workers can view their jobs or open public posts"
  on public.jobs for select to authenticated
  using (
    (booking_type = 'public_post' and status = 'open')
    or exists (
      select 1 from public.workers w
      where w.id = jobs.worker_id and w.user_id = (select auth.uid())
    )
  );

create policy "Customers can create their own jobs"
  on public.jobs for insert to authenticated
  with check ((select auth.uid()) = customer_id);

create policy "Customers can update their own jobs"
  on public.jobs for update to authenticated
  using ((select auth.uid()) = customer_id)
  with check ((select auth.uid()) = customer_id);

create policy "Assigned workers can update assigned jobs"
  on public.jobs for update to authenticated
  using (
    exists (
      select 1 from public.workers w
      where w.id = jobs.worker_id and w.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workers w
      where w.id = jobs.worker_id and w.user_id = (select auth.uid())
    )
  );

create policy "Customers and assigned workers can view job approvals"
  on public.job_approvals for select to authenticated
  using (
    (select auth.uid()) = customer_id
    or exists (
      select 1 from public.workers w
      where w.id = job_approvals.worker_id and w.user_id = (select auth.uid())
    )
  );

create policy "Assigned workers can create job approvals"
  on public.job_approvals for insert to authenticated
  with check (
    exists (
      select 1 from public.workers w
      where w.id = job_approvals.worker_id and w.user_id = (select auth.uid())
    )
  );

create policy "Customers can respond to job approvals"
  on public.job_approvals for update to authenticated
  using ((select auth.uid()) = customer_id)
  with check ((select auth.uid()) = customer_id);

create policy "Job participants can view messages"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      left join public.workers w on w.id = j.worker_id
      where j.id = messages.job_id
        and (j.customer_id = (select auth.uid()) or w.user_id = (select auth.uid()))
    )
  );

create policy "Job participants can send messages"
  on public.messages for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and exists (
      select 1 from public.jobs j
      left join public.workers w on w.id = j.worker_id
      where j.id = messages.job_id
        and (j.customer_id = (select auth.uid()) or w.user_id = (select auth.uid()))
    )
  );

create policy "Anyone can view worker reviews"
  on public.reviews for select to anon, authenticated
  using (true);

create policy "Customers can review their own completed jobs"
  on public.reviews for insert to authenticated
  with check (
    (select auth.uid()) = customer_id
    and exists (
      select 1 from public.jobs j
      where j.id = reviews.job_id
        and j.customer_id = (select auth.uid())
        and j.status = 'completed'
    )
  );

grant usage on schema public to anon, authenticated;
grant select on public.service_categories, public.workers, public.reviews to anon, authenticated;
grant select, insert, update on public.profiles, public.jobs, public.job_approvals, public.messages to authenticated;
grant insert on public.reviews to authenticated;
