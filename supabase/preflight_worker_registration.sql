-- Run in the target SQL Editor only after review. All statements are read-only.
begin isolation level repeatable read read only;

select current_database() as database_name, current_user as inspection_role,
       statement_timestamp() as inspected_at, to_regclass('supabase_migrations.schema_migrations') as ledger;

-- Return ledger metadata as a result set, even if a CLI ledger has never been initialized.
-- query_to_xml executes only this fixed SELECT. Recorded SQL bodies are omitted.
with ledger as (
  select case when to_regclass('supabase_migrations.schema_migrations') is not null then
    query_to_xml($ledger$
      select version::text as version, to_jsonb(m)->>'name' as name,
        coalesce(jsonb_array_length(nullif(to_jsonb(m)->'statements', 'null'::jsonb)), 0) as recorded_statement_count
      from supabase_migrations.schema_migrations m order by version
    $ledger$, false, false, '') end as rows
)
select entry.* from ledger cross join lateral xmltable('/table/row' passing ledger.rows
  columns version text path 'version', name text path 'name',
    recorded_statement_count integer path 'recorded_statement_count') as entry;

select label, signature, to_regprocedure(signature) is not null as present
from (values
  ('Phase 0A', 'baas_private.current_profile_id()'),
  ('Phase 0A', 'baas_private.owns_approved_worker(uuid)'),
  ('Phase 0A', 'baas_private.choose_customer_role()'),
  ('Phase 0A', 'public.get_or_create_profile()'),
  ('Phase 0A', 'public.choose_customer_role()'),
  ('Phase 2', 'public.create_direct_booking(uuid,uuid,text,text,text,timestamptz,text[])'),
  ('Phase 2', 'public.act_on_direct_booking(uuid,uuid,text,jsonb)'),
  ('Phase 2', 'public.get_direct_booking(uuid)'),
  ('Registration', 'public.choose_worker_role()'),
  ('Registration', 'public.get_my_worker_profile()'),
  ('Registration', 'public.save_worker_registration(text,text,text,numeric,text,uuid[],text)'),
  ('Registration', 'baas_private.review_worker_registration(uuid,boolean)')
) as expected(label,signature);

select n.nspname as schema_name, c.relname as object_name, c.relkind, c.relrowsecurity as rls_enabled
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where (n.nspname = 'public' and c.relname in ('profiles','workers','service_categories','jobs','messages',
    'worker_directory','worker_directory_reviews','booking_quotations','booking_events','workers_one_approved_record_per_owner_idx'))
   or (n.nspname = 'baas_private' and c.relname in ('clerk_issuers','profile_identities','worker_additional_categories',
    'worker_additional_categories_category_idx','direct_booking_operations'))
order by 1,2;

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns where table_schema = 'public' and (
  (table_name = 'profiles' and column_name in ('id','role','role_selected','onboarding_completed','customer_onboarding_retained','worker_onboarding_retained'))
  or (table_name = 'workers' and column_name in ('user_id','category_id','is_verified','approved_at','rejected_at'))
  or (table_name = 'jobs' and column_name in ('customer_id','worker_id','is_direct_request')))
order by 1,2;

select conrelid::regclass as relation, conname, convalidated, pg_get_constraintdef(oid) as definition
from pg_catalog.pg_constraint where conrelid in (to_regclass('public.profiles'), to_regclass('public.workers'),
  to_regclass('public.jobs'), to_regclass('public.messages'), to_regclass('baas_private.profile_identities'),
  to_regclass('baas_private.worker_additional_categories')) and contype in ('f','p','u','c') order by 1,2;

select n.nspname as schema_name, p.oid::regprocedure as function_name, p.prosecdef as security_definer,
       p.proowner::regrole as owner, p.proconfig as function_settings,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
       pg_get_functiondef(p.oid) as definition
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','baas_private') and p.prokind = 'f' and p.proname in (
  'current_profile_id','get_or_create_profile','choose_customer_role','choose_worker_role','get_my_worker_profile',
  'save_worker_registration','review_worker_registration','owns_approved_worker','can_read_job','act_on_direct_booking')
order by 1,2;

-- Includes inherited permissions and separately granted column privileges.
select roles.name as api_role, targets.name as relation,
       has_any_column_privilege(roles.name,to_regclass(targets.name),'INSERT,UPDATE') as can_insert_or_update,
       has_table_privilege(roles.name,to_regclass(targets.name),'DELETE,TRUNCATE,TRIGGER') as can_delete_truncate_or_trigger,
       has_any_column_privilege(roles.name,to_regclass(targets.name),'SELECT') as can_select_some_columns
from (values ('anon'),('authenticated')) roles(name)
cross join (values ('public.profiles'),('public.workers'),('public.jobs'),('baas_private.clerk_issuers'),
  ('baas_private.profile_identities'),('baas_private.worker_additional_categories')) targets(name)
order by 1,2;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_catalog.pg_policies where (schemaname = 'public' and tablename in ('profiles','workers','jobs','messages'))
  or (schemaname = 'baas_private' and tablename in ('clerk_issuers','profile_identities','worker_additional_categories'))
order by 1,2,3;

select c.oid::regclass as relation, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) as definition
from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid=t.tgrelid
where not t.tgisinternal and c.oid in (to_regclass('public.profiles'),to_regclass('public.workers'),to_regclass('public.jobs'))
order by 1,2;

select pg_get_viewdef(to_regclass('public.worker_directory'), true) as worker_directory_definition;

-- Run aggregate checks once the Phase 0A table and column prerequisites exist.
do $$
declare
  issuer_count bigint;
  provisioning_count bigint;
  linked_count bigint;
  booked_unlinked_count bigint;
  approved_customer_count bigint;
  multiple_worker_owner_count bigint;
begin
  if to_regclass('baas_private.clerk_issuers') is not null and to_regclass('baas_private.profile_identities') is not null then
    select count(*), count(*) filter (where provisioning_enabled) into issuer_count, provisioning_count from baas_private.clerk_issuers;
    select count(*) into linked_count from baas_private.profile_identities;
    raise notice 'Clerk issuers: %, provisioning enabled: %, linked profiles: %', issuer_count, provisioning_count, linked_count;
    if to_regclass('public.jobs') is not null then
      select count(distinct j.customer_id) into booked_unlinked_count from public.jobs j
        where not exists (select 1 from baas_private.profile_identities i where i.profile_id = j.customer_id);
      raise notice 'Booking owners without a Clerk link: %', booked_unlinked_count;
    end if;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='workers' and column_name='approved_at') then
    select count(*) into approved_customer_count from public.workers w join public.profiles p on p.id=w.user_id
      where p.role='customer' and (w.approved_at is not null or w.is_verified);
    select count(*) into multiple_worker_owner_count from (
      select user_id from public.workers where user_id is not null group by user_id having count(*)>1) owners;
    raise notice 'Customer-owned worker rows with verification markers: %, owners with multiple worker rows: %',
      approved_customer_count, multiple_worker_owner_count;
  end if;
end;
$$;

rollback;
