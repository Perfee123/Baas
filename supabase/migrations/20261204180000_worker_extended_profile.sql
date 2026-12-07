begin;

-- Ensure all 8 marketplace service categories exist (including Cleaner).
insert into public.service_categories (
  slug, name, description, icon_name, base_hourly_rate_lkr, supports_half_hour, sort_order, is_active
)
values (
  'cleaner',
  'Cleaner',
  'Home deep cleaning, kitchen & bathroom sanitization',
  'sparkles',
  1500.00,
  true,
  8,
  true
)
on conflict (slug) do nothing;

-- Extended public marketplace fields on workers (work places, working hours, experience).
-- NIC and residential address remain strictly private in baas_private (admin + owning worker only).
alter table public.workers
  add column if not exists work_places text[] not null default '{}',
  add column if not exists working_hours jsonb,
  add column if not exists years_experience text;

create table if not exists baas_private.worker_verification_details (
  worker_id uuid primary key references public.workers(id) on delete cascade,
  nic_number text,
  home_address text,
  updated_at timestamptz not null default now()
);

alter table baas_private.worker_verification_details enable row level security;
revoke all on baas_private.worker_verification_details from public, anon, authenticated;

-- Update public directory view with non-sensitive extended fields only.
create or replace view public.worker_directory with (security_barrier = true) as
select w.id, w.full_name, w.category_id, w.hourly_rate_lkr, w.rating,
  w.completed_jobs, w.distance_km, w.location_area, w.work_places,
  w.working_hours, w.years_experience, w.avatar_url,
  w.is_verified, w.is_available, w.bio, w.portfolio_urls, w.created_at, w.updated_at,
  to_jsonb(c) as category
from public.workers w
join public.service_categories c on c.id = w.category_id
join public.profiles p on p.id = w.user_id
where w.is_verified and w.approved_at is not null and c.is_active
  and p.role = 'worker' and p.role_selected and p.onboarding_completed;

-- Include private verification fields + public extended fields in the worker's own profile RPC.
create or replace function baas_private.get_my_worker_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id,
    'full_name', w.full_name,
    'phone', coalesce(p.phone, w.phone),
    'location_area', w.location_area,
    'work_places', w.work_places,
    'working_hours', w.working_hours,
    'years_experience', w.years_experience,
    'portfolio_urls', w.portfolio_urls,
    'hourly_rate_lkr', w.hourly_rate_lkr,
    'bio', w.bio,
    'nic_number', v.nic_number,
    'home_address', coalesce(v.home_address, p.home_address),
    'category_ids', array[w.category_id] || array(
      select c.category_id from baas_private.worker_additional_categories c
      where c.worker_id = w.id order by c.category_id
    ),
    'verification', case when w.rejected_at is not null then 'rejected'
      when w.is_verified and w.approved_at is not null then 'approved' else 'pending' end
  )
  from public.workers w
  join public.profiles p on p.id = w.user_id
  left join baas_private.worker_verification_details v on v.worker_id = w.id
  where p.id = (select baas_private.current_profile_id())
    and p.role = 'worker' and p.role_selected and p.onboarding_completed
  order by (w.is_verified and w.approved_at is not null) desc, w.created_at, w.id
  limit 1;
$$;

create or replace function baas_private.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[]
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  work_record public.workers;
  clean_nic text := upper(regexp_replace(coalesce(nic, ''), '[\s-]+', '', 'g'));
  clean_address text := trim(coalesce(private_address, ''));
begin
  if actor is null then
    raise exception 'Worker profile is unavailable' using errcode = '42501';
  end if;

  select w.* into work_record
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where p.id = actor and p.role = 'worker' and p.role_selected and p.onboarding_completed
  order by (w.is_verified and w.approved_at is not null) desc, w.created_at, w.id
  limit 1 for update;

  if work_record.id is null then
    raise exception 'Worker profile is unavailable' using errcode = '42501';
  end if;

  if clean_nic !~ '^(?:\d{9}[VX]|\d{12})$' then
    raise exception 'Invalid Sri Lankan NIC number' using errcode = '22023';
  end if;

  if char_length(clean_address) not between 5 and 500 then
    raise exception 'Invalid residential address' using errcode = '22023';
  end if;

  update public.workers w set
    work_places = coalesce(places, '{}'::text[]),
    working_hours = hours,
    years_experience = nullif(trim(coalesce(experience, '')), ''),
    portfolio_urls = coalesce(portfolio, '{}'::text[])
  where w.id = work_record.id;

  insert into baas_private.worker_verification_details (worker_id, nic_number, home_address, updated_at)
  values (work_record.id, clean_nic, clean_address, now())
  on conflict (worker_id) do update set
    nic_number = excluded.nic_number,
    home_address = excluded.home_address,
    updated_at = now();
end;
$$;

create or replace function public.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[]
) returns void
language sql security invoker set search_path = '' as $$
  select baas_private.save_worker_extended_profile(nic, private_address, places, hours, experience, portfolio);
$$;

revoke execute on function baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[]),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[]) from public, anon, authenticated;
grant execute on function baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[]),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[]) to authenticated;

notify pgrst, 'reload schema';

commit;
