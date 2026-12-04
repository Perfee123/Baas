-- Run after both migrations. Queries are read-only and show no customer details.
begin isolation level repeatable read read only;

-- An empty result requires ledger reconciliation. The schema checks can still run.
with ledger as (
  select case when to_regclass('supabase_migrations.schema_migrations') is not null then
    query_to_xml($ledger$
      select version::text as version, to_jsonb(m)->>'name' as name
      from supabase_migrations.schema_migrations m
      where version::text in ('20261204121211','20261204122508') order by version
    $ledger$, false, false, '') end as rows
)
select entry.* from ledger cross join lateral xmltable('/table/row' passing ledger.rows
  columns version text path 'version', name text path 'name') as entry;

select table_name, column_name, is_nullable, column_default from information_schema.columns
where table_schema = 'public' and ((table_name = 'workers' and column_name = 'rejected_at')
  or (table_name = 'profiles' and column_name in ('customer_onboarding_retained','worker_onboarding_retained')))
order by 1,2;

with expected(signature, authenticated_can_execute, definer) as (values
  ('public.choose_customer_role()',true,false),
  ('public.choose_worker_role()',true,false),
  ('public.get_my_worker_profile()',true,false),
  ('public.save_worker_registration(text,text,text,numeric,text,uuid[],text)',true,false),
  ('baas_private.choose_customer_role()',true,true),
  ('baas_private.choose_worker_role()',true,true),
  ('baas_private.get_my_worker_profile()',true,true),
  ('baas_private.save_worker_registration(text,text,text,numeric,text,uuid[],text)',true,true),
  ('baas_private.review_worker_registration(uuid,boolean)',false,false)
)
select e.signature, coalesce(p.oid is not null and p.prosecdef = e.definer
  and not has_function_privilege('anon',p.oid,'EXECUTE')
  and has_function_privilege('authenticated',p.oid,'EXECUTE') = e.authenticated_can_execute,false) as matches_expected
from expected e left join pg_catalog.pg_proc p on p.oid = to_regprocedure(e.signature)
order by e.signature;

select not exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='review_worker_registration') as no_public_review_rpc,
  (select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('baas_private.worker_additional_categories')) as category_rls_enabled,
  (select convalidated from pg_catalog.pg_constraint where conrelid='public.workers'::regclass
    and conname='workers_rejection_excludes_approval') as approval_constraint_valid;

select roles.name as api_role, targets.name as relation,
  not has_any_column_privilege(roles.name,targets.name,'INSERT,UPDATE')
    and not has_table_privilege(roles.name,targets.name,'DELETE,TRUNCATE,TRIGGER') as direct_writes_denied
from (values ('anon'),('authenticated')) roles(name)
cross join (values ('public.profiles'),('public.workers'),('public.jobs'),('baas_private.profile_identities'),
  ('baas_private.clerk_issuers'),('baas_private.worker_additional_categories')) targets(name)
order by 1,2;

select count(*) as ineligible_directory_rows
from public.worker_directory directory
left join public.workers worker on worker.id = directory.id
left join public.profiles profile on profile.id = worker.user_id
left join public.service_categories category on category.id = worker.category_id
where worker.is_verified is distinct from true or worker.approved_at is null or worker.rejected_at is not null
  or profile.role is distinct from 'worker' or profile.role_selected is distinct from true
  or profile.onboarding_completed is distinct from true or category.is_active is distinct from true;

select count(*) filter (where owner.id is null) as missing_booking_owners,
  count(*) filter (where j.worker_id is not null and worker.id is null) as missing_assigned_workers
from public.jobs j left join public.profiles owner on owner.id=j.customer_id
left join public.workers worker on worker.id=j.worker_id;

-- Run this same sample query before deployment and again after. Replace the two
-- NULLs with the controlled customer's UUID and one of their existing booking UUIDs.
with sample(profile_id, booking_id) as (values (null::uuid, null::uuid))
select exists (select 1 from public.profiles p where p.id=sample.profile_id) as same_profile_exists,
       exists (select 1 from baas_private.profile_identities i where i.profile_id=sample.profile_id) as clerk_mapping_exists,
       exists (select 1 from public.jobs j where j.id=sample.booking_id and j.customer_id=sample.profile_id) as same_booking_owner
from sample where sample.profile_id is not null and sample.booking_id is not null;

rollback;
