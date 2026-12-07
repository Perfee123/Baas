begin;

-- Fix Supabase Security Advisor "Security Definer View" (CRITICAL) alerts on
-- public.worker_directory and public.worker_directory_reviews by converting both
-- views to security_invoker = true backed by scoped SECURITY DEFINER reader functions
-- in baas_private (preserving anon/authenticated directory access while keeping
-- underlying public.workers, public.profiles, public.reviews, and public.jobs private).

create schema if not exists baas_private;

alter table public.workers
  add column if not exists approved_at timestamptz,
  add column if not exists work_places text[] not null default '{}',
  add column if not exists working_hours jsonb,
  add column if not exists years_experience text;

create or replace function baas_private.list_public_workers()
returns table (
  id uuid,
  full_name text,
  category_id uuid,
  hourly_rate_lkr numeric(10, 2),
  rating numeric(3, 2),
  completed_jobs integer,
  distance_km numeric(5, 2),
  location_area text,
  work_places text[],
  working_hours jsonb,
  years_experience text,
  avatar_url text,
  is_verified boolean,
  is_available boolean,
  bio text,
  portfolio_urls text[],
  created_at timestamptz,
  updated_at timestamptz,
  category jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.id,
    w.full_name,
    w.category_id,
    w.hourly_rate_lkr,
    w.rating,
    w.completed_jobs,
    w.distance_km,
    w.location_area,
    w.work_places,
    w.working_hours,
    w.years_experience,
    w.avatar_url,
    w.is_verified,
    w.is_available,
    w.bio,
    w.portfolio_urls,
    w.created_at,
    w.updated_at,
    to_jsonb(c) as category
  from public.workers w
  join public.service_categories c on c.id = w.category_id
  left join public.profiles p on p.id = w.user_id
  where w.is_verified
    and w.approved_at is not null
    and c.is_active
    and (
      w.user_id is null
      or (p.role = 'worker' and p.onboarding_completed)
    );
$$;

create or replace function baas_private.list_public_worker_reviews()
returns table (
  id uuid,
  worker_id uuid,
  rating integer,
  comment text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.worker_id, r.rating, r.comment, r.created_at
  from public.reviews r
  join baas_private.list_public_workers() w on w.id = r.worker_id
  join public.jobs j on j.id = r.job_id and j.customer_id = r.customer_id and j.worker_id = r.worker_id
  where j.status = 'completed';
$$;

grant usage on schema baas_private to anon, authenticated;
revoke execute on function baas_private.list_public_workers(), baas_private.list_public_worker_reviews() from public;
grant execute on function baas_private.list_public_workers(), baas_private.list_public_worker_reviews() to anon, authenticated, service_role;

drop view if exists public.worker_directory_reviews;
drop view if exists public.worker_directory;

create view public.worker_directory
  with (security_invoker = true, security_barrier = true)
as
  select * from baas_private.list_public_workers();

create view public.worker_directory_reviews
  with (security_invoker = true, security_barrier = true)
as
  select * from baas_private.list_public_worker_reviews();

revoke all on public.worker_directory, public.worker_directory_reviews from public;
grant select on public.worker_directory, public.worker_directory_reviews to anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;
