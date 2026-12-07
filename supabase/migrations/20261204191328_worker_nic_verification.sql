begin;

do $$
begin
  if not (select relrowsecurity from pg_catalog.pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'Storage row-level security must be enabled before collecting NIC photos';
  end if;
end;
$$;

-- A private, write-once document pair keyed by the mapped profile UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('worker-nic', 'worker-nic', false, 5242880, array['image/jpeg']);

create function baas_private.can_upload_worker_nic(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select baas_private.current_profile_id())
      and p.role = 'worker' and p.role_selected and not p.onboarding_completed
      and object_name in (p.id::text || '/front.jpg', p.id::text || '/back.jpg')
  );
$$;

revoke execute on function baas_private.can_upload_worker_nic(text) from public, anon, authenticated;
grant execute on function baas_private.can_upload_worker_nic(text) to authenticated;

-- Restrictive boundaries also deny access under permissive policies for other buckets.
create policy worker_nic_client_read_boundary on storage.objects as restrictive for select to public
  using (bucket_id <> 'worker-nic');
create policy worker_nic_anon_insert_boundary on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'worker-nic');
create policy worker_nic_insert_boundary on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'worker-nic' or baas_private.can_upload_worker_nic(name));
create policy worker_nic_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'worker-nic' and baas_private.can_upload_worker_nic(name));
create policy worker_nic_immutable on storage.objects as restrictive for update to public
  using (bucket_id <> 'worker-nic') with check (bucket_id <> 'worker-nic');
create policy worker_nic_no_client_delete on storage.objects as restrictive for delete to public
  using (bucket_id <> 'worker-nic');

create function baas_private.worker_nic_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'front', exists (select 1 from storage.objects o where o.bucket_id = 'worker-nic' and o.name = p.id::text || '/front.jpg'),
    'back', exists (select 1 from storage.objects o where o.bucket_id = 'worker-nic' and o.name = p.id::text || '/back.jpg')
  )
  from public.profiles p
  where p.id = (select baas_private.current_profile_id()) and p.role = 'worker' and p.role_selected;
$$;

create function public.get_my_worker_nic_status()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select baas_private.worker_nic_status();
$$;

revoke execute on function baas_private.worker_nic_status(), public.get_my_worker_nic_status() from public, anon, authenticated;
grant execute on function baas_private.worker_nic_status(), public.get_my_worker_nic_status() to authenticated;

-- Preserve the registration RPC signature and all existing verification decisions.
create or replace function baas_private.save_worker_registration(
  profile_name text, profile_phone text, work_area text, hourly_rate numeric, biography text,
  category_ids uuid[], clerk_avatar text default null
) returns public.profiles language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  result public.profiles;
  work_record public.workers;
  approved boolean;
begin
  -- Serialize onboarding retries, worker profile edits and role selection for this account.
  select p.* into result from public.profiles p where p.id = actor and p.role = 'worker' and p.role_selected for update;
  if not found then raise exception 'Worker profile is unavailable' using errcode = '42501'; end if;

  if coalesce(char_length(trim(profile_name)), 0) not between 2 and 200
     or profile_phone is null or profile_phone !~ '^\+94[1-9][0-9]{8}$'
     or coalesce(char_length(trim(work_area)), 0) not between 2 and 120
     or coalesce(char_length(trim(biography)), 0) not between 1 and 4000
     or hourly_rate is null or hourly_rate <= 0 or hourly_rate > 99999999.99 or hourly_rate <> round(hourly_rate, 2)
     or (clerk_avatar is not null and (length(clerk_avatar) > 2048 or clerk_avatar !~ '^https://img\.clerk\.com/[^[:space:]]+$')) then
    raise exception 'Invalid worker profile details' using errcode = '22023';
  end if;

  select w.* into work_record from public.workers w where w.user_id = actor
  order by (w.is_verified and w.approved_at is not null) desc, w.created_at, w.id limit 1 for update;
  approved := coalesce(work_record.is_verified and work_record.approved_at is not null, false);
  if not approved then
    if coalesce(cardinality(category_ids), 0) not between 1 and 10 or array_ndims(category_ids) <> 1
       or array_lower(category_ids, 1) <> 1 or cardinality(category_ids) <> (
         select count(*) from public.service_categories c where c.is_active and c.id = any(category_ids)
       ) then raise exception 'Select valid service categories' using errcode = '22023'; end if;
  end if;

  if not result.onboarding_completed and baas_private.worker_nic_status() is distinct from '{"front":true,"back":true}'::jsonb then
    raise exception 'Both NIC images are required' using errcode = '55000';
  end if;

  if work_record.id is null then
    insert into public.workers (user_id, full_name, location_area, hourly_rate_lkr, bio, category_id, avatar_url,
      is_verified, is_available, approved_at, rejected_at)
    values (actor, trim(profile_name), trim(work_area), hourly_rate, trim(biography), category_ids[1], clerk_avatar,
      false, true, null, null)
    returning * into work_record;
  else
    update public.workers w set full_name = trim(profile_name), location_area = trim(work_area),
      hourly_rate_lkr = hourly_rate, bio = trim(biography), avatar_url = coalesce(clerk_avatar, w.avatar_url),
      category_id = case when approved then w.category_id else category_ids[1] end
    where w.id = work_record.id;
  end if;

  if not approved then
    delete from baas_private.worker_additional_categories where worker_id = work_record.id;
    insert into baas_private.worker_additional_categories (worker_id, category_id)
      select work_record.id, category from unnest(category_ids[2:]) as selected(category);
  end if;

  update public.profiles p set full_name = trim(profile_name), phone = profile_phone, onboarding_completed = true,
    avatar_url = coalesce(clerk_avatar, p.avatar_url)
  where p.id = actor returning * into result;
  return result;
end;
$$;

notify pgrst, 'reload schema';
commit;
