begin;

-- 1. Storage bucket for worker portfolio & verification photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'worker-media',
  'worker-media',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Allow authenticated workers to upload/read their own folder in worker-media
drop policy if exists "Workers can upload own media" on storage.objects;
create policy "Workers can upload own media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'worker-media'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Workers can update own media" on storage.objects;
create policy "Workers can update own media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'worker-media'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Workers can read own media" on storage.objects;
create policy "Workers can read own media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'worker-media'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

-- 2. Add NIC front/back columns to private verification details
alter table baas_private.worker_verification_details
  add column if not exists nic_front_url text,
  add column if not exists nic_back_url text;

-- 3. Ensure save_worker_extended_profile persists all fields including NIC photos & portfolio URLs
create or replace function baas_private.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[],
  nic_front text default null,
  nic_back text default null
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

drop function if exists public.save_worker_extended_profile(text, text, text[], jsonb, text, text[]);
create or replace function public.save_worker_extended_profile(
  nic text,
  private_address text,
  places text[],
  hours jsonb,
  experience text,
  portfolio text[],
  nic_front text default null,
  nic_back text default null
) returns void
language sql security invoker set search_path = '' as $$
  select baas_private.save_worker_extended_profile(
    nic, private_address, places, hours, experience, portfolio, nic_front, nic_back
  );
$$;

revoke execute on function baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text) from public, anon, authenticated;
grant execute on function baas_private.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text),
  public.save_worker_extended_profile(text, text, text[], jsonb, text, text[], text, text) to authenticated;

-- 4. Update admin_list_worker_applications to include nic_front_url & nic_back_url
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

-- 5. Full Admin CRUD RPCs (service_role only)
create or replace function public.admin_update_worker(
  target_worker uuid,
  new_name text,
  new_rate numeric,
  new_area text,
  new_experience text,
  new_bio text,
  new_available boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.workers set
    full_name = coalesce(nullif(trim(new_name), ''), full_name),
    hourly_rate_lkr = case when new_rate > 0 then new_rate else hourly_rate_lkr end,
    location_area = coalesce(nullif(trim(new_area), ''), location_area),
    years_experience = nullif(trim(coalesce(new_experience, '')), ''),
    bio = coalesce(nullif(trim(new_bio), ''), bio),
    is_available = coalesce(new_available, is_available)
  where id = target_worker;
  if not found then raise exception 'Worker not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_delete_worker(target_worker uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workers where id = target_worker;
  if not found then raise exception 'Worker not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_update_booking_status(target_job uuid, new_status text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs set status = new_status, updated_at = now() where id = target_job;
  if not found then raise exception 'Booking not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_delete_booking(target_job uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.jobs where id = target_job;
  if not found then raise exception 'Booking not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_update_user_role(
  target_profile uuid,
  new_role text,
  new_onboarded boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set
    role = coalesce(nullif(trim(new_role), ''), role),
    onboarding_completed = coalesce(new_onboarded, onboarding_completed),
    updated_at = now()
  where id = target_profile;
  if not found then raise exception 'Profile not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_delete_user(target_profile uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles where id = target_profile;
  if not found then raise exception 'Profile not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_upsert_category(
  cat_id uuid,
  cat_slug text,
  cat_name text,
  cat_desc text,
  cat_rate numeric,
  cat_half_hour boolean,
  cat_order integer,
  cat_active boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare out_id uuid;
begin
  if cat_id is null then
    insert into public.service_categories (
      slug, name, description, base_hourly_rate_lkr, supports_half_hour, sort_order, is_active
    ) values (
      trim(cat_slug), trim(cat_name), nullif(trim(coalesce(cat_desc, '')), ''),
      cat_rate, coalesce(cat_half_hour, true), coalesce(cat_order, 10), coalesce(cat_active, true)
    ) returning id into out_id;
  else
    update public.service_categories set
      slug = coalesce(nullif(trim(cat_slug), ''), slug),
      name = coalesce(nullif(trim(cat_name), ''), name),
      description = nullif(trim(coalesce(cat_desc, '')), ''),
      base_hourly_rate_lkr = case when cat_rate > 0 then cat_rate else base_hourly_rate_lkr end,
      supports_half_hour = coalesce(cat_half_hour, supports_half_hour),
      sort_order = coalesce(cat_order, sort_order),
      is_active = coalesce(cat_active, is_active)
    where id = cat_id returning id into out_id;
  end if;
  return out_id;
end;
$$;

create or replace function public.admin_delete_category(cat_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.service_categories where id = cat_id;
  if not found then raise exception 'Category not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_list_reviews()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', r.id,
      'job_id', r.job_id,
      'rating', r.rating,
      'comment', r.comment,
      'tip_lkr', r.tip_lkr,
      'created_at', r.created_at,
      'worker_name', w.full_name,
      'customer_name', p.full_name
    ) as row_data,
    r.created_at
    from public.reviews r
    left join public.workers w on w.id = r.worker_id
    left join public.profiles p on p.id = r.customer_id
    order by r.created_at desc
    limit 200
  ) sub;
$$;

create or replace function public.admin_delete_review(target_review uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reviews where id = target_review;
  if not found then raise exception 'Review not found' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function
  public.admin_update_worker(uuid, text, numeric, text, text, text, boolean),
  public.admin_delete_worker(uuid),
  public.admin_update_booking_status(uuid, text),
  public.admin_delete_booking(uuid),
  public.admin_update_user_role(uuid, text, boolean),
  public.admin_delete_user(uuid),
  public.admin_upsert_category(uuid, text, text, text, numeric, boolean, integer, boolean),
  public.admin_delete_category(uuid),
  public.admin_list_reviews(),
  public.admin_delete_review(uuid)
from public, anon, authenticated;

grant execute on function
  public.admin_list_worker_applications(text),
  public.admin_update_worker(uuid, text, numeric, text, text, text, boolean),
  public.admin_delete_worker(uuid),
  public.admin_update_booking_status(uuid, text),
  public.admin_delete_booking(uuid),
  public.admin_update_user_role(uuid, text, boolean),
  public.admin_delete_user(uuid),
  public.admin_upsert_category(uuid, text, text, text, numeric, boolean, integer, boolean),
  public.admin_delete_category(uuid),
  public.admin_list_reviews(),
  public.admin_delete_review(uuid)
to service_role;

notify pgrst, 'reload schema';

commit;
