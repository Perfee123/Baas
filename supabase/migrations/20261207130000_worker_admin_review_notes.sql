begin;

-- 1. Admin review feedback & structured portfolio columns on public.workers
alter table public.workers
  add column if not exists admin_review_note text,
  add column if not exists admin_reviewed_at timestamptz,
  add column if not exists portfolio_items jsonb not null default '[]'::jsonb;

-- 1b. Public-readable bucket for worker portfolio showcase images (NIC stays in private worker-nic / worker-media)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'worker-portfolio',
  'worker-portfolio',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set public = true;

drop policy if exists "Anyone can view worker portfolio photos" on storage.objects;
create policy "Anyone can view worker portfolio photos"
  on storage.objects for select to public
  using (bucket_id = 'worker-portfolio');

drop policy if exists "Workers can upload own portfolio photos" on storage.objects;
create policy "Workers can upload own portfolio photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'worker-portfolio'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Workers can update own portfolio photos" on storage.objects;
create policy "Workers can update own portfolio photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'worker-portfolio'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Workers can delete own portfolio photos" on storage.objects;
create policy "Workers can delete own portfolio photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'worker-portfolio'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

-- 2. Sync Clerk primary email to public.profiles so admin dashboard always sees user & worker emails
create or replace function baas_private.sync_my_profile_email(profile_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  clean_email text := lower(trim(coalesce(profile_email, '')));
begin
  if actor is null then
    return;
  end if;
  if char_length(clean_email) between 3 and 320
     and clean_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    update public.profiles
    set email = clean_email,
        updated_at = now()
    where id = actor
      and email is distinct from clean_email;
  end if;
end;
$$;

create or replace function public.sync_my_profile_email(profile_email text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select baas_private.sync_my_profile_email(profile_email);
$$;

revoke execute on function baas_private.sync_my_profile_email(text), public.sync_my_profile_email(text) from public, anon, authenticated;
grant execute on function baas_private.sync_my_profile_email(text), public.sync_my_profile_email(text) to authenticated;

-- 3. Include admin_review_note, admin_reviewed_at, is_available, and portfolio_items in the owning worker's profile RPC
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
    'portfolio_items', coalesce(w.portfolio_items, '[]'::jsonb),
    'is_available', w.is_available,
    'hourly_rate_lkr', w.hourly_rate_lkr,
    'bio', w.bio,
    'nic_number', v.nic_number,
    'home_address', coalesce(v.home_address, p.home_address),
    'admin_review_note', w.admin_review_note,
    'admin_reviewed_at', w.admin_reviewed_at,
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

-- 3b. Persist portfolio_items (with title & description) alongside portfolio_urls in save_worker_extended_profile
create or replace function baas_private.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[],
  nic_front text default null,
  nic_back text default null,
  portfolio_meta jsonb default null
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
    portfolio_urls = coalesce(portfolio, '{}'::text[]),
    portfolio_items = case
      when portfolio_meta is not null and jsonb_typeof(portfolio_meta) = 'array' then portfolio_meta
      else w.portfolio_items
    end
  where w.id = work_record.id;

  insert into baas_private.worker_verification_details (
    worker_id, nic_number, home_address, nic_front_url, nic_back_url, updated_at
  )
  values (
    work_record.id,
    clean_nic,
    clean_address,
    nullif(trim(coalesce(nic_front, '')), ''),
    nullif(trim(coalesce(nic_back, '')), ''),
    now()
  )
  on conflict (worker_id) do update set
    nic_number = excluded.nic_number,
    home_address = excluded.home_address,
    nic_front_url = coalesce(excluded.nic_front_url, baas_private.worker_verification_details.nic_front_url),
    nic_back_url = coalesce(excluded.nic_back_url, baas_private.worker_verification_details.nic_back_url),
    updated_at = now();
end;
$$;

drop function if exists public.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text);
create or replace function public.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[],
  nic_front text default null,
  nic_back text default null,
  portfolio_meta jsonb default null
) returns void
language sql security invoker set search_path = '' as $$
  select baas_private.save_worker_extended_profile(
    nic, private_address, places, hours, experience, portfolio, nic_front, nic_back, portfolio_meta
  );
$$;

revoke execute on function
  baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text, jsonb),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text, jsonb)
from public, anon, authenticated;
grant execute on function
  baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text, jsonb),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text, jsonb)
to authenticated;

-- 3c. Expose portfolio_items in worker_directory view for customer browsing
drop view if exists public.worker_directory_reviews;
drop view if exists public.worker_directory;
drop function if exists baas_private.list_public_workers();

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
  portfolio_items jsonb,
  created_at timestamptz,
  updated_at timestamptz,
  category jsonb
)
language sql stable security definer set search_path = '' as $$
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
    coalesce(w.portfolio_items, '[]'::jsonb) as portfolio_items,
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
language sql stable security definer set search_path = '' as $$
  select r.id, r.worker_id, r.rating, r.comment, r.created_at
  from public.reviews r
  join baas_private.list_public_workers() w on w.id = r.worker_id
  join public.jobs j on j.id = r.job_id and j.customer_id = r.customer_id and j.worker_id = r.worker_id
  where j.status = 'completed';
$$;

revoke execute on function baas_private.list_public_workers(), baas_private.list_public_worker_reviews() from public;
grant execute on function baas_private.list_public_workers(), baas_private.list_public_worker_reviews() to anon, authenticated, service_role;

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

-- 3d. Participant profile RPCs for chats & direct booking details (customer <-> worker)
create or replace function baas_private.direct_booking_customer_profile(target_job_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when baas_private.can_read_job(target_job_id, false) then (
    select jsonb_build_object(
      'full_name', p.full_name,
      'avatar_url', p.avatar_url,
      'area', j.area,
      'member_since', p.created_at,
      'completed_bookings', (
        select count(*) from public.jobs cj
        where cj.customer_id = p.id and cj.status = 'completed'
      )
    )
    from public.jobs j
    join public.profiles p on p.id = j.customer_id
    where j.id = target_job_id
  ) else null end;
$$;

create or replace function baas_private.direct_booking_worker_profile(target_job_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when baas_private.can_read_job(target_job_id, false) then (
    select jsonb_build_object(
      'id', w.id,
      'full_name', coalesce(w.full_name, j.request_worker_name),
      'avatar_url', coalesce(w.avatar_url, p.avatar_url),
      'location_area', w.location_area,
      'category_name', c.name,
      'rating', w.rating,
      'hourly_rate_lkr', w.hourly_rate_lkr,
      'is_verified', w.is_verified,
      'completed_jobs', w.completed_jobs
    )
    from public.jobs j
    left join public.workers w on w.id = j.worker_id
    left join public.profiles p on p.id = w.user_id
    left join public.service_categories c on c.id = w.category_id
    where j.id = target_job_id
  ) else null end;
$$;

create or replace function public.get_direct_booking(booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('job', to_jsonb(j),
    'payment', baas_private.direct_booking_payment_summary(j.id),
    'customer_profile', baas_private.direct_booking_customer_profile(j.id),
    'worker_profile', baas_private.direct_booking_worker_profile(j.id),
    'address', (select d.address from public.get_job_private_details(j.id) d),
    'quotations', coalesce((select jsonb_agg(to_jsonb(q) order by q.version desc)
      from public.booking_quotations q where q.job_id = j.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc, e.id desc) from (
      select id, actor_role, action, previous_status, status, quotation_id, created_at
      from public.booking_events where job_id = j.id order by created_at desc, id desc limit 100
    ) e), '[]'::jsonb))
  from (select id, worker_id, customer_id, title, request_worker_name, issue_description, area,
      scheduled_for, status, worker_accepted_at, rejection_reason, shared_issue_photos, updated_at
    from public.jobs where id = booking and is_direct_request) j;
$$;

create or replace function baas_private.get_chat_participants(job_ids uuid[])
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'job_id', j.id,
    'customer_name', cp.full_name,
    'customer_avatar_url', cp.avatar_url,
    'worker_name', coalesce(w.full_name, j.request_worker_name),
    'worker_avatar_url', coalesce(w.avatar_url, wp.avatar_url),
    'worker_category_name', c.name
  )), '[]'::jsonb)
  from public.jobs j
  left join public.profiles cp on cp.id = j.customer_id
  left join public.workers w on w.id = j.worker_id
  left join public.profiles wp on wp.id = w.user_id
  left join public.service_categories c on c.id = w.category_id
  where j.id = any(coalesce(job_ids, '{}'::uuid[]))
    and j.is_direct_request
    and baas_private.can_read_job(j.id, false);
$$;

create or replace function public.get_chat_participants(job_ids uuid[])
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select baas_private.get_chat_participants(job_ids);
$$;

revoke execute on function
  baas_private.direct_booking_customer_profile(uuid),
  baas_private.direct_booking_worker_profile(uuid),
  baas_private.get_chat_participants(uuid[]),
  public.get_chat_participants(uuid[])
from public, anon, authenticated;

grant execute on function
  baas_private.direct_booking_customer_profile(uuid),
  baas_private.direct_booking_worker_profile(uuid),
  baas_private.get_chat_participants(uuid[]),
  public.get_chat_participants(uuid[]),
  public.get_direct_booking(uuid)
to authenticated;

-- 4. Include admin_review_note and admin_reviewed_at in admin_list_worker_applications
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
      'portfolio_items', coalesce(w.portfolio_items, '[]'::jsonb),
      'rating', w.rating,
      'completed_jobs', w.completed_jobs,
      'is_verified', w.is_verified,
      'is_available', w.is_available,
      'approved_at', w.approved_at,
      'rejected_at', w.rejected_at,
      'admin_review_note', w.admin_review_note,
      'admin_reviewed_at', w.admin_reviewed_at,
      'created_at', w.created_at,
      'nic_number', v.nic_number,
      'nic_front_url', v.nic_front_url,
      'nic_back_url', v.nic_back_url,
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

-- 5. Update admin_review_worker to accept an optional review_note (e.g. rejection reason)
drop function if exists public.admin_review_worker(uuid, boolean);
create or replace function public.admin_review_worker(
  target_worker uuid,
  approve boolean,
  review_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_note text := nullif(trim(coalesce(review_note, '')), '');
begin
  if to_regprocedure('baas_private.review_worker_registration(uuid,boolean)') is not null then
    perform baas_private.review_worker_registration(target_worker, approve);
    update public.workers
    set admin_review_note = case when approve and clean_note is null then null else coalesce(clean_note, admin_review_note) end,
        admin_reviewed_at = clock_timestamp()
    where id = target_worker;
  else
    update public.workers w set
      is_verified = approve,
      approved_at = case when approve then clock_timestamp() end,
      rejected_at = case when not approve then clock_timestamp() end,
      admin_review_note = case when approve and clean_note is null then null else coalesce(clean_note, admin_review_note) end,
      admin_reviewed_at = clock_timestamp()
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

-- 6. Allow admin to send a feedback message to a pending/rejected worker requesting fixes (e.g. missing description)
create or replace function public.admin_send_worker_feedback(
  target_worker uuid,
  review_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_note text := nullif(trim(coalesce(review_note, '')), '');
begin
  if clean_note is null or char_length(clean_note) > 2000 then
    raise exception 'Review message must be between 1 and 2000 characters' using errcode = '22023';
  end if;

  update public.workers
  set admin_review_note = clean_note,
      admin_reviewed_at = clock_timestamp(),
      rejected_at = case when is_verified and approved_at is not null then rejected_at else null end
  where id = target_worker;

  if not found then
    raise exception 'Worker not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function
  public.admin_review_worker(uuid, boolean, text),
  public.admin_send_worker_feedback(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.admin_review_worker(uuid, boolean, text),
  public.admin_send_worker_feedback(uuid, text)
to service_role;

notify pgrst, 'reload schema';

commit;
