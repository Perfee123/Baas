-- psql -X -v ON_ERROR_STOP=1 -v release=N -f supabase/tests/phase_0a_release_validation.sql
begin read only;
select set_config('baas.validation_release', :'release', true);

do $$
declare release_number integer := current_setting('baas.validation_release')::integer;
begin
  if release_number not between 1 and 5 then raise exception 'Select release 1 through 5'; end if;
  if not has_table_privilege('anon', 'public.worker_directory', 'SELECT')
    or not has_table_privilege('authenticated', 'public.worker_directory_reviews', 'SELECT')
    or exists (select 1 from information_schema.columns where table_schema = 'public'
      and ((table_name = 'worker_directory' and column_name in ('phone', 'user_id'))
        or (table_name = 'worker_directory_reviews' and column_name in ('customer_id', 'job_id', 'tip_lkr')))) then
    raise exception 'Directory projection or grants failed';
  end if;
  if release_number < 5 then
    if not has_table_privilege('anon', 'public.workers', 'SELECT')
      or not has_table_privilege('authenticated', 'public.reviews', 'SELECT') then
      raise exception 'Legacy directory reads were removed early';
    end if;
  elsif has_any_column_privilege('anon', 'public.workers', 'SELECT')
    or has_any_column_privilege('authenticated', 'public.workers', 'SELECT')
    or has_any_column_privilege('anon', 'public.reviews', 'SELECT')
    or has_any_column_privilege('authenticated', 'public.reviews', 'SELECT') then
    raise exception 'Legacy directory access is still granted';
  end if;

  if release_number >= 2 then
    if exists (select 1 from baas_private.clerk_issuers where provisioning_enabled)
      or has_table_privilege('authenticated', 'baas_private.profile_identities', 'SELECT,INSERT,UPDATE,DELETE')
      or (select count(*) from pg_class where oid in
        ('baas_private.profile_identities'::regclass, 'baas_private.clerk_issuers'::regclass) and relrowsecurity) <> 2 then
      raise exception 'Identity tables are exposed or provisioning is open';
    end if;
  end if;
  if release_number >= 3 then
    if exists (select 1 from public.workers w left join public.profiles p on p.id = w.user_id
        where w.user_id is not null and p.id is null)
      or exists (select 1 from public.messages m left join public.profiles p on p.id = m.sender_id where p.id is null) then
      raise exception 'Historical actor UUID has no matching profile';
    end if;
  end if;
  if release_number = 3 and (select count(*) from pg_constraint
      where (conrelid, conname) in (('public.profiles'::regclass, 'profiles_id_fkey'),
        ('public.workers'::regclass, 'workers_user_id_fkey'), ('public.messages'::regclass, 'messages_sender_id_fkey'))
        and confrelid = 'auth.users'::regclass and convalidated) <> 3 then
    raise exception 'Legacy relationships were changed before release 4';
  end if;
  if release_number >= 4 then
    if not has_function_privilege('authenticated', 'public.get_or_create_profile()', 'EXECUTE')
      or has_function_privilege('anon', 'public.get_or_create_profile()', 'EXECUTE')
      or has_any_column_privilege('authenticated', 'public.workers', 'UPDATE')
      or has_column_privilege('authenticated', 'public.jobs', 'stripe_payment_intent_id', 'SELECT')
      or not exists (select 1 from storage.buckets where id = 'job-attachments' and not public)
      or (select count(*) from pg_constraint
        where (conrelid, conname) in (('public.workers'::regclass, 'workers_profile_fkey'),
          ('public.messages'::regclass, 'messages_sender_profile_fkey'))
          and confrelid = 'public.profiles'::regclass and convalidated) <> 2 then
      raise exception 'Resolver, FK, worker permissions, or Storage check failed';
    end if;
  end if;
end;
$$;
rollback;
