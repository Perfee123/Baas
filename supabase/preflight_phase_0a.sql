-- Read-only inventory. Run before deployment in the target project's SQL Editor.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets order by id;

select n.nspname, c.relname, t.tgname, pg_get_triggerdef(t.oid) as definition
from pg_trigger t join pg_class c on c.oid=t.tgrelid
join pg_namespace n on n.oid=c.relnamespace
where not t.tgisinternal and n.nspname in ('auth','public','storage')
order by 1,2,3;

select to_regclass('supabase_migrations.schema_migrations') as migration_history;
do $$
declare versions text;
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    execute 'select string_agg(version::text, '', '' order by version) from supabase_migrations.schema_migrations'
      into versions;
    raise notice 'Applied migration versions: %', coalesce(versions, '(none)');
  end if;
end;
$$;
select conrelid::regclass as source_table, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f'
  and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass,
                    'public.workers'::regclass, 'public.jobs'::regclass)
order by 1, 2;

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where (schemaname = 'public' and tablename in
  ('profiles', 'service_categories', 'workers', 'jobs', 'job_approvals', 'messages', 'reviews'))
  or (schemaname = 'storage' and tablename = 'objects')
order by 1, 2, 3;

select c.relname as table_name, a.attname as column_name, a.attacl as explicit_column_grants
from pg_attribute a
join pg_class c on c.oid = a.attrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in
  ('profiles', 'service_categories', 'workers', 'jobs', 'job_approvals', 'messages', 'reviews')
  and a.attnum > 0 and not a.attisdropped and a.attacl is not null
order by 1, 2;

select table_name, grantee, privilege_type
from information_schema.table_privileges
where table_schema = 'public' and table_name in
  ('profiles', 'service_categories', 'workers', 'jobs', 'job_approvals', 'messages', 'reviews')
  and grantee in ('PUBLIC', 'anon', 'authenticated')
order by 1, 2, 3;

select distinct src.oid::regclass as source_table, dependent.oid::regclass as dependent_view
from pg_depend d
join pg_rewrite r on d.classid = 'pg_rewrite'::regclass and r.oid = d.objid
join pg_class src on d.refclassid = 'pg_class'::regclass and src.oid = d.refobjid
join pg_class dependent on dependent.oid = r.ev_class and dependent.oid <> src.oid
where src.oid in ('public.profiles'::regclass, 'public.workers'::regclass, 'public.jobs'::regclass,
                  'public.job_approvals'::regclass, 'public.messages'::regclass, 'public.reviews'::regclass)
order by 1, 2;

select schemaname, tablename, pubname
from pg_publication_tables
where schemaname = 'public' and tablename in
  ('profiles', 'workers', 'jobs', 'job_approvals', 'messages', 'reviews');

-- These UUIDs have no linkage evidence in the legacy schema. Reconcile them
-- against a verified mapping before enabling Clerk self-provisioning.
select p.id as legacy_profile_id, p.role, p.onboarding_completed,
       exists (select 1 from public.jobs j where j.customer_id = p.id) as has_bookings,
       exists (select 1 from public.workers w where w.user_id = p.id) as has_worker_record,
       exists (select 1 from public.messages m where m.sender_id = p.id) as has_messages
from public.profiles p
order by p.id;

select user_id, count(*) as worker_records
from public.workers
where user_id is not null
group by user_id
having count(*) > 1;
