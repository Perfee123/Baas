begin;

-- Ensure prerequisite schema, columns, and private tables exist so this migration
-- runs cleanly even if applied standalone in Supabase SQL Editor.
create schema if not exists baas_private;

alter table public.workers
  add column if not exists approved_at timestamptz,
  add column if not exists rejected_at timestamptz,
  add column if not exists work_places text[] not null default '{}',
  add column if not exists working_hours jsonb,
  add column if not exists years_experience text;

create table if not exists baas_private.worker_additional_categories (
  worker_id uuid not null references public.workers(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete cascade,
  primary key (worker_id, category_id)
);

create table if not exists baas_private.worker_verification_details (
  worker_id uuid primary key references public.workers(id) on delete cascade,
  nic_number text,
  home_address text,
  updated_at timestamptz not null default now()
);

alter table baas_private.worker_additional_categories enable row level security;
alter table baas_private.worker_verification_details enable row level security;
revoke all on baas_private.worker_additional_categories, baas_private.worker_verification_details from public, anon, authenticated;

-- Trusted service_role-only RPCs for the Baas Admin Panel.
-- Explicitly revoked from public, anon, and authenticated so mobile clients cannot call them.

create or replace function public.admin_dashboard_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pending_workers', (
      select count(*) from public.workers w
      where not w.is_verified and w.approved_at is null and w.rejected_at is null
    ),
    'approved_workers', (
      select count(*) from public.workers w
      where w.is_verified and w.approved_at is not null
    ),
    'rejected_workers', (
      select count(*) from public.workers w
      where w.rejected_at is not null
    ),
    'total_customers', (
      select count(*) from public.profiles p where p.role = 'customer'
    ),
    'total_workers_profiles', (
      select count(*) from public.profiles p where p.role = 'worker'
    ),
    'total_bookings', (
      select count(*) from public.jobs
    ),
    'active_bookings', (
      select count(*) from public.jobs j
      where j.status not in ('completed', 'cancelled', 'rejected')
    ),
    'completed_bookings', (
      select count(*) from public.jobs j where j.status = 'completed'
    )
  );
$$;

create or replace function public.admin_list_worker_applications(status_filter text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', w.id,
      'user_id', w.user_id,
      'full_name', w.full_name,
      'email', p.email,
      'phone', coalesce(p.phone, w.phone),
      'avatar_url', coalesce(w.avatar_url, p.avatar_url),
      'location_area', w.location_area,
      'work_places', w.work_places,
      'working_hours', w.working_hours,
      'years_experience', w.years_experience,
      'hourly_rate_lkr', w.hourly_rate_lkr,
      'bio', w.bio,
      'portfolio_urls', w.portfolio_urls,
      'rating', w.rating,
      'completed_jobs', w.completed_jobs,
      'is_verified', w.is_verified,
      'is_available', w.is_available,
      'approved_at', w.approved_at,
      'rejected_at', w.rejected_at,
      'created_at', w.created_at,
      'nic_number', v.nic_number,
      'home_address', coalesce(v.home_address, p.home_address),
      'primary_category', jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name),
      'additional_categories', coalesce((
        select jsonb_agg(jsonb_build_object('id', ac.id, 'slug', ac.slug, 'name', ac.name) order by ac.sort_order)
        from baas_private.worker_additional_categories wac
        join public.service_categories ac on ac.id = wac.category_id
        where wac.worker_id = w.id
      ), '[]'::jsonb),
      'verification', case
        when w.rejected_at is not null then 'rejected'
        when w.is_verified and w.approved_at is not null then 'approved'
        else 'pending'
      end
    ) as row_data,
    w.created_at
    from public.workers w
    left join public.profiles p on p.id = w.user_id
    left join public.service_categories c on c.id = w.category_id
    left join baas_private.worker_verification_details v on v.worker_id = w.id
    where (
      status_filter is null
      or status_filter = 'all'
      or (status_filter = 'pending' and not w.is_verified and w.approved_at is null and w.rejected_at is null)
      or (status_filter = 'approved' and w.is_verified and w.approved_at is not null)
      or (status_filter = 'rejected' and w.rejected_at is not null)
    )
  ) sub;
$$;

create or replace function public.admin_review_worker(target_worker uuid, approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regprocedure('baas_private.review_worker_registration(uuid,boolean)') is not null then
    perform baas_private.review_worker_registration(target_worker, approve);
  else
    update public.workers w set
      is_verified = approve,
      approved_at = case when approve then clock_timestamp() end,
      rejected_at = case when not approve then clock_timestamp() end
    where w.id = target_worker
      and approve is not null
      and not w.is_verified
      and w.approved_at is null
      and w.rejected_at is null;
    if not found then
      raise exception 'Pending worker application unavailable' using errcode = '55000';
    end if;
  end if;
end;
$$;

create or replace function public.admin_set_worker_availability(target_worker uuid, available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.workers set is_available = available where id = target_worker;
  if not found then
    raise exception 'Worker not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_list_bookings(status_filter text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', j.id,
      'title', j.title,
      'status', j.status,
      'booking_type', j.booking_type,
      'area', j.area,
      'address', j.address,
      'hourly_rate_lkr', j.hourly_rate_lkr,
      'total_amount_lkr', j.total_amount_lkr,
      'payment_status', j.payment_status,
      'scheduled_for', j.scheduled_for,
      'created_at', j.created_at,
      'updated_at', j.updated_at,
      'customer_name', cp.full_name,
      'customer_phone', cp.phone,
      'worker_name', w.full_name,
      'category_name', sc.name
    ) as row_data,
    j.created_at
    from public.jobs j
    left join public.profiles cp on cp.id = j.customer_id
    left join public.workers w on w.id = j.worker_id
    left join public.service_categories sc on sc.id = j.category_id
    where status_filter is null or status_filter = 'all' or j.status = status_filter
    limit 200
  ) sub;
$$;

create or replace function public.admin_list_users()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'phone', p.phone,
      'role', p.role,
      'onboarding_completed', p.onboarding_completed,
      'created_at', p.created_at
    ) as row_data,
    p.created_at
    from public.profiles p
    order by p.created_at desc
    limit 250
  ) sub;
$$;

revoke execute on function
  public.admin_dashboard_overview(),
  public.admin_list_worker_applications(text),
  public.admin_review_worker(uuid, boolean),
  public.admin_set_worker_availability(uuid, boolean),
  public.admin_list_bookings(text),
  public.admin_list_users()
from public, anon, authenticated;

grant usage on schema public, baas_private to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant select, insert, update, delete on all tables in schema baas_private to service_role;

grant execute on function
  public.admin_dashboard_overview(),
  public.admin_list_worker_applications(text),
  public.admin_review_worker(uuid, boolean),
  public.admin_set_worker_availability(uuid, boolean),
  public.admin_list_bookings(text),
  public.admin_list_users()
to service_role;

notify pgrst, 'reload schema';

commit;
