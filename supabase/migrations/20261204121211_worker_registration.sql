begin;

alter table public.workers add column rejected_at timestamptz,
  add constraint workers_rejection_excludes_approval check (rejected_at is null or (not is_verified and approved_at is null));

-- The first category retains the existing directory and booking relationship.
create table baas_private.worker_additional_categories (
  worker_id uuid not null references public.workers(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete cascade,
  primary key (worker_id, category_id)
);
create index worker_additional_categories_category_idx on baas_private.worker_additional_categories(category_id);
alter table baas_private.worker_additional_categories enable row level security;
revoke all on baas_private.worker_additional_categories from public, anon, authenticated;

create function baas_private.choose_worker_role() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  update public.profiles set role = 'worker', role_selected = true
    where id = baas_private.current_profile_id() and role in ('customer', 'worker') and not onboarding_completed
    returning * into result;
  if not found then raise exception 'Worker role selection is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

-- An unfinished signup can still go back and choose Customer.
create or replace function baas_private.choose_customer_role() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  update public.profiles set role = 'customer', role_selected = true
  where id = baas_private.current_profile_id() and (role = 'customer' or (role = 'worker' and not onboarding_completed))
    returning * into result;
  if not found then raise exception 'Customer role selection is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

create function baas_private.get_my_worker_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id, 'full_name', w.full_name, 'phone', coalesce(p.phone, w.phone),
    'location_area', w.location_area, 'hourly_rate_lkr', w.hourly_rate_lkr, 'bio', w.bio,
    'category_ids', array[w.category_id] || array(select c.category_id from baas_private.worker_additional_categories c
      where c.worker_id = w.id order by c.category_id),
    'verification', case when w.rejected_at is not null then 'rejected'
      when w.is_verified and w.approved_at is not null then 'approved' else 'pending' end)
  from public.workers w join public.profiles p on p.id = w.user_id
  where p.id = (select baas_private.current_profile_id()) and p.role = 'worker' and p.role_selected and p.onboarding_completed
  order by (w.is_verified and w.approved_at is not null) desc, w.created_at, w.id limit 1;
$$;

create function baas_private.save_worker_registration(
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

-- Run through the trusted SQL review process after independently verifying the applicant.
create function baas_private.review_worker_registration(target_worker uuid, approve boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.workers w set is_verified = approve,
    approved_at = case when approve then clock_timestamp() end,
    rejected_at = case when not approve then clock_timestamp() end
  from public.profiles p where w.id = target_worker and p.id = w.user_id
    and p.role = 'worker' and p.role_selected and p.onboarding_completed and approve is not null
    and not w.is_verified and w.approved_at is null and w.rejected_at is null;
  if not found then raise exception 'Pending worker application unavailable' using errcode = '55000'; end if;
end;
$$;

create function public.choose_worker_role() returns public.profiles
language sql security invoker set search_path = '' as $$ select baas_private.choose_worker_role(); $$;
create function public.get_my_worker_profile() returns jsonb
language sql stable security invoker set search_path = '' as $$ select baas_private.get_my_worker_profile(); $$;
create function public.save_worker_registration(profile_name text, profile_phone text, work_area text, hourly_rate numeric,
  biography text, category_ids uuid[], clerk_avatar text default null) returns public.profiles
language sql security invoker set search_path = '' as $$
  select baas_private.save_worker_registration(profile_name, profile_phone, work_area, hourly_rate, biography, category_ids, clerk_avatar);
$$;

revoke execute on function baas_private.review_worker_registration(uuid, boolean) from public, anon, authenticated;
revoke execute on function baas_private.choose_worker_role(), public.choose_worker_role(),
  baas_private.get_my_worker_profile(), public.get_my_worker_profile(),
  baas_private.save_worker_registration(text,text,text,numeric,text,uuid[],text),
  public.save_worker_registration(text,text,text,numeric,text,uuid[],text) from public, anon, authenticated;
grant execute on function baas_private.choose_worker_role(), public.choose_worker_role(),
  baas_private.get_my_worker_profile(), public.get_my_worker_profile(),
  baas_private.save_worker_registration(text,text,text,numeric,text,uuid[],text),
  public.save_worker_registration(text,text,text,numeric,text,uuid[],text) to authenticated;

commit;
