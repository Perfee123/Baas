begin;

-- Persist completed onboarding when an existing customer moves between workspaces.
-- The profile UUID and the foreign keys that reference it are untouched.
alter table public.profiles
  add column customer_onboarding_retained boolean not null default false,
  add column worker_onboarding_retained boolean not null default false;

create or replace function baas_private.choose_worker_role() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  update public.profiles p set
    role = 'worker',
    role_selected = true,
    customer_onboarding_retained = case when p.role = 'customer' then p.onboarding_completed else p.customer_onboarding_retained end,
    onboarding_completed = case when p.role = 'customer' then p.worker_onboarding_retained else p.onboarding_completed end
  where p.id = baas_private.current_profile_id() and p.role in ('customer', 'worker')
  returning * into result;
  if not found then raise exception 'Worker role selection is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

create or replace function baas_private.choose_customer_role() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  update public.profiles p set
    role = 'customer',
    role_selected = true,
    worker_onboarding_retained = case when p.role = 'worker' then p.onboarding_completed else p.worker_onboarding_retained end,
    onboarding_completed = case when p.role = 'worker' then p.customer_onboarding_retained else p.onboarding_completed end
  where p.id = baas_private.current_profile_id()
    and (p.role = 'customer' or (p.role = 'worker' and (not p.onboarding_completed or p.customer_onboarding_retained)))
  returning * into result;
  if not found then raise exception 'Customer role selection is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

-- Keep the existing authenticated invoker wrappers and their explicit grants.
notify pgrst, 'reload schema';
commit;
