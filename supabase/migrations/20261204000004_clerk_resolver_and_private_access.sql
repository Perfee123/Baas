begin;

do $$
begin
  if exists (select 1 from baas_private.clerk_issuers where provisioning_enabled) then
    raise exception 'Close provisioning before authentication cutover';
  end if;
end;
$$;
lock table public.workers, public.messages in share row exclusive mode;

-- Keep legacy SELECT and its policies for existing customer builds.
drop policy "Workers can update their own profile" on public.workers;
drop policy "Customers can review their own completed jobs" on public.reviews;
revoke insert, update, delete, truncate, references, trigger on public.workers, public.reviews from public, anon, authenticated;
do $$
declare relation record;
begin
  for relation in
    select c.relname, string_agg(quote_ident(a.attname), ', ' order by a.attnum) as columns
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.oid in ('public.workers'::regclass, 'public.reviews'::regclass)
      and a.attnum > 0 and not a.attisdropped and a.attacl is not null
    group by c.relname
  loop
    execute format('revoke insert (%1$s), update (%1$s), references (%1$s) on public.%2$I from public, anon, authenticated',
      relation.columns, relation.relname);
  end loop;
end;
$$;

alter table public.profiles
  add column role_selected boolean not null default false,
  alter column id set default gen_random_uuid();

update public.profiles set role_selected = true where onboarding_completed;

alter table public.workers
  add column approved_at timestamptz,
  alter column is_verified set default false;

create unique index workers_one_approved_record_per_owner_idx on public.workers (user_id)
  where approved_at is not null and user_id is not null;

-- Retain the UUID of any historical actor who lacks a profile. Leave legacy
-- profiles unlinked until the operator verifies their Clerk identity.
insert into public.profiles (id, email)
select a.id, a.email
from auth.users a
join (
  select user_id as id from public.workers where user_id is not null
  union
  select sender_id from public.messages
) actor on actor.id = a.id
on conflict (id) do nothing;

alter table public.workers
  add constraint workers_profile_fkey foreign key (user_id) references public.profiles (id) on delete set null;
alter table public.messages
  add constraint messages_sender_profile_fkey foreign key (sender_id) references public.profiles (id) on delete restrict;
alter table public.workers drop constraint workers_user_id_fkey;
alter table public.messages drop constraint messages_sender_id_fkey;
alter table public.profiles drop constraint profiles_id_fkey;

-- Existing Supabase Auth consumers can still create legacy records. Clerk
-- does not use this trigger, and signup metadata cannot assign a role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create function baas_private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select i.profile_id
  from baas_private.profile_identities i
  where i.issuer = (select auth.jwt()->>'iss')
    and i.subject = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated';
$$;

create function baas_private.get_or_create_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  claims jsonb := auth.jwt();
  clerk_issuer text := claims->>'iss';
  clerk_subject text := claims->>'sub';
  allow_provisioning boolean;
  profile_record public.profiles;
begin
  if claims->>'role' is distinct from 'authenticated'
     or clerk_subject is null or clerk_subject !~ '^user_[A-Za-z0-9]+$' then
    raise exception 'A Clerk session is required' using errcode = '42501';
  end if;
  select provisioning_enabled into allow_provisioning
  from baas_private.clerk_issuers where issuer = clerk_issuer;
  if not found then
    raise exception 'Clerk issuer is not configured' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(clerk_issuer || ':' || clerk_subject, 0));
  select * into profile_record from public.profiles where id = baas_private.current_profile_id();
  if found then
    return profile_record;
  end if;
  if not allow_provisioning then
    raise exception 'Profile linking is pending' using errcode = '42501';
  end if;

  insert into public.profiles default values returning * into profile_record;
  insert into baas_private.profile_identities (issuer, subject, profile_id, link_source)
  values (clerk_issuer, clerk_subject, profile_record.id, 'provisioned');
  return profile_record;
end;
$$;

create function baas_private.choose_customer_role()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_record public.profiles;
begin
  update public.profiles set role_selected = true
  where id = baas_private.current_profile_id() and role = 'customer'
  returning * into profile_record;
  if not found then
    raise exception 'Customer role selection is unavailable' using errcode = '42501';
  end if;
  return profile_record;
end;
$$;

create function baas_private.save_customer_profile(profile_name text, profile_phone text, profile_address text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_record public.profiles;
begin
  if profile_name is null or char_length(trim(profile_name)) not between 2 and 200
     or profile_phone is null or profile_phone !~ '^\+94[1-9][0-9]{8}$'
     or profile_address is null or char_length(trim(profile_address)) not between 5 and 500 then
    raise exception 'Invalid profile details' using errcode = '22023';
  end if;
  update public.profiles
  set full_name = trim(profile_name), phone = profile_phone,
      home_address = trim(profile_address), onboarding_completed = true
  where id = baas_private.current_profile_id() and role = 'customer' and role_selected
  returning * into profile_record;
  if not found then
    raise exception 'Customer profile is unavailable' using errcode = '42501';
  end if;
  return profile_record;
end;
$$;

create function public.get_or_create_profile() returns public.profiles
language sql security invoker set search_path = ''
as $$ select baas_private.get_or_create_profile(); $$;
create function public.choose_customer_role() returns public.profiles
language sql security invoker set search_path = ''
as $$ select baas_private.choose_customer_role(); $$;
create function public.save_customer_profile(profile_name text, profile_phone text, profile_address text)
returns public.profiles language sql security invoker set search_path = ''
as $$ select baas_private.save_customer_profile(profile_name, profile_phone, profile_address); $$;

create function baas_private.owns_approved_worker(target_worker_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workers w join public.profiles p on p.id = w.user_id
    where w.id = target_worker_id and p.id = (select baas_private.current_profile_id())
      and w.approved_at is not null and w.is_verified
      and p.role = 'worker' and p.role_selected and p.onboarding_completed
  );
$$;

create function baas_private.can_read_job(target_job_id uuid, include_private_details boolean)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = target_job_id and (
      j.customer_id = (select baas_private.current_profile_id())
      or (baas_private.owns_approved_worker(j.worker_id) and (
        not include_private_details
        or j.status in ('accepted', 'in_progress', 'awaiting_completion', 'completed')
      ))
    )
  );
$$;

create function baas_private.get_job_private_details(target_job_id uuid)
returns table (address text, photo_urls text[])
language sql stable security definer set search_path = ''
as $$
  select j.address, j.photo_urls from public.jobs j
  where j.id = target_job_id and baas_private.can_read_job(j.id, true);
$$;

create function public.get_job_private_details(target_job_id uuid)
returns table (address text, photo_urls text[])
language sql stable security invoker set search_path = ''
as $$ select * from baas_private.get_job_private_details(target_job_id); $$;

revoke execute on all functions in schema baas_private from public, anon, authenticated;
grant execute on all functions in schema baas_private to authenticated;
revoke execute on function public.get_or_create_profile(), public.choose_customer_role(),
  public.save_customer_profile(text, text, text), public.get_job_private_details(uuid)
  from public, anon, authenticated;
grant execute on function public.get_or_create_profile(), public.choose_customer_role(),
  public.save_customer_profile(text, text, text), public.get_job_private_details(uuid) to authenticated;

-- Replace the complete set of repo-managed policies on these tables. Fail
-- the migration on unexpected policies so operators can review live drift.
do $$
declare
  policy_record record;
  expected_policies text[] := array[
    'Users can view their own profile', 'Users can insert their own profile', 'Users can update their own profile',
    'Anyone can view active service categories', 'Anyone can view verified workers', 'Workers can update their own profile',
    'Customers can view their own jobs', 'Assigned workers can view their jobs or open public posts',
    'Customers can create their own jobs', 'Customers can update their own jobs', 'Assigned workers can update assigned jobs',
    'Customers and assigned workers can view job approvals', 'Assigned workers can create job approvals',
    'Customers can respond to job approvals', 'Job participants can view messages', 'Job participants can send messages',
    'Anyone can view worker reviews', 'Customers can review their own completed jobs'
  ];
begin
  for policy_record in select tablename, policyname from pg_catalog.pg_policies
    where schemaname = 'public' and tablename in
      ('profiles', 'service_categories', 'jobs', 'job_approvals', 'messages')
  loop
    if not policy_record.policyname = any(expected_policies) then
      raise exception 'Review unexpected policy on %.%', policy_record.tablename, policy_record.policyname;
    end if;
    execute format('drop policy %I on public.%I', policy_record.policyname, policy_record.tablename);
  end loop;
end;
$$;

revoke all on public.profiles, public.service_categories, public.jobs, public.job_approvals, public.messages from public, anon, authenticated;

-- Table-level revocation does not remove separately granted column privileges.
do $$
declare
  relation record;
begin
  for relation in
    select c.relname, string_agg(quote_ident(a.attname), ', ' order by a.attnum) as columns
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in
      ('profiles', 'service_categories', 'jobs', 'job_approvals', 'messages')
      and a.attnum > 0 and not a.attisdropped and a.attacl is not null
    group by c.relname
  loop
    execute format('revoke all (%s) on public.%I from public, anon, authenticated', relation.columns, relation.relname);
  end loop;
end;
$$;

create policy own_profile on public.profiles for select to authenticated
  using (id = (select baas_private.current_profile_id()));
grant select on public.profiles to authenticated;

create policy active_categories on public.service_categories for select to anon, authenticated using (is_active);
grant select on public.service_categories to anon, authenticated;

alter table public.jobs add column issue_description text;
alter table public.messages add column pre_acceptance_visible boolean not null default false;

create policy job_participants on public.jobs for select to authenticated
  using (customer_id = (select baas_private.current_profile_id()) or baas_private.owns_approved_worker(worker_id));
grant select (id, customer_id, worker_id, category_id, booking_type, title, area,
  status, issue_description, scheduled_for, arrived_at, completed_at, created_at, updated_at) on public.jobs to authenticated;

create policy matching_job_approvals on public.job_approvals for select to authenticated
  using (exists (
    select 1 from public.jobs j where j.id = job_id and j.customer_id = job_approvals.customer_id
      and j.worker_id = job_approvals.worker_id and baas_private.can_read_job(j.id, false)
  ));
grant select on public.job_approvals to authenticated;

create policy private_job_messages on public.messages for select to authenticated
  using (baas_private.can_read_job(job_id, true) or
    (pre_acceptance_visible and baas_private.can_read_job(job_id, false)));
grant select on public.messages to authenticated;

drop policy "Authenticated users can upload their own avatar" on storage.objects;
drop policy "Authenticated users can update their own avatar" on storage.objects;
create policy mapped_avatar_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text);
create policy mapped_avatar_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text);

insert into storage.buckets (id, name, public) values ('job-attachments', 'job-attachments', false) on conflict (id) do nothing;

do $$
begin
  if exists (select 1 from storage.buckets where id = 'job-attachments' and public) then
    raise exception 'Inventory and remediate the existing public job-attachments bucket before migration';
  end if;
end;
$$;

create function baas_private.can_read_job_attachment(object_name text)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select case when object_name ~ '^issue/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' then baas_private.can_read_job(split_part(object_name, '/', 2)::uuid, false) when (storage.foldername(object_name))[1] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then baas_private.can_read_job(((storage.foldername(object_name))[1])::uuid, true)
    else false end;
$$;
revoke execute on function baas_private.can_read_job_attachment(text) from public, anon, authenticated;
grant execute on function baas_private.can_read_job_attachment(text) to authenticated;

-- Restrictive policies also constrain other project's permissive Storage policies.
create policy anonymous_job_attachment_boundary on storage.objects as restrictive for select to anon
  using (bucket_id <> 'job-attachments');
create policy private_job_attachment_boundary on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'job-attachments' or baas_private.can_read_job_attachment(name));
create policy job_attachment_participants on storage.objects for select to authenticated
  using (bucket_id = 'job-attachments' and baas_private.can_read_job_attachment(name));
create policy defer_job_attachment_inserts on storage.objects as restrictive for insert to public
  with check (bucket_id <> 'job-attachments' or (
    case when name ~ '^issue/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' then baas_private.can_read_job(split_part(name, '/', 2)::uuid, false) else false end
  ));
create policy issue_attachment_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'job-attachments' and case
    when name ~ '^issue/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    then baas_private.can_read_job(split_part(name, '/', 2)::uuid, false) else false end);
create policy defer_job_attachment_updates on storage.objects as restrictive for update to public
  using (bucket_id <> 'job-attachments') with check (bucket_id <> 'job-attachments' or (
    case when name ~ '^issue/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' then baas_private.can_read_job(split_part(name, '/', 2)::uuid, false) else false end
  ));
create policy defer_job_attachment_deletes on storage.objects as restrictive for delete to public
  using (bucket_id <> 'job-attachments');

create or replace view public.worker_directory with (security_barrier = true) as
select w.id, w.full_name, w.category_id, w.hourly_rate_lkr, w.rating,
  w.completed_jobs, w.distance_km, w.location_area, w.avatar_url,
  w.is_verified, w.is_available, w.bio, w.portfolio_urls, w.created_at, w.updated_at,
  to_jsonb(c) as category
from public.workers w
join public.service_categories c on c.id = w.category_id
join public.profiles p on p.id = w.user_id
where w.is_verified and w.approved_at is not null and c.is_active
  and p.role = 'worker' and p.role_selected and p.onboarding_completed;


create function baas_private.create_customer_job(target_worker uuid, brief text, exact_address text, work_area text, appointment timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  insert into public.jobs(customer_id,worker_id,category_id,title,description,issue_description,address,area,scheduled_for,hourly_rate_lkr,status)
select p.id,w.id,w.category_id,c.name,trim(brief),trim(brief),trim(exact_address),nullif(trim(work_area),''),appointment,w.hourly_rate_lkr,'open'
from public.profiles p join public.worker_directory w on w.id=target_worker join public.service_categories c on c.id=w.category_id
where p.id=actor and p.role='customer' and p.onboarding_completed and w.is_available
and length(trim(brief)) between 1 and 4000 and length(trim(exact_address)) between 5 and 500
and (work_area is null or length(trim(work_area))<=120)
returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.create_customer_job(target_worker uuid, brief text, exact_address text, work_area text, appointment timestamptz)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.create_customer_job(target_worker, brief, exact_address, work_area, appointment);
$$;
revoke execute on function baas_private.create_customer_job(uuid, text, text, text, timestamptz), public.create_customer_job(uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function baas_private.create_customer_job(uuid, text, text, text, timestamptz), public.create_customer_job(uuid, text, text, text, timestamptz) to authenticated;

create function baas_private.change_job_state(job uuid, action text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  update public.jobs j set status = case action when 'accept' then 'accepted' when 'start' then 'in_progress'
when 'finish' then 'awaiting_completion' when 'confirm' then 'completed' else 'cancelled' end,
completed_at=case when action='confirm' then now() else j.completed_at end
where j.id=job and (
(j.customer_id=actor and ((action='cancel' and j.status in ('open','pending_approval','accepted')) or (action='confirm' and j.status='awaiting_completion')))
or (baas_private.owns_approved_worker(j.worker_id) and ((action in ('accept','reject') and j.status in ('open','pending_approval'))
or (action='start' and j.status='accepted') or (action='finish' and j.status='in_progress'))))
returning j.id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.change_job_state(job uuid, action text)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.change_job_state(job, action);
$$;
revoke execute on function baas_private.change_job_state(uuid, text), public.change_job_state(uuid, text) from public, anon, authenticated;
grant execute on function baas_private.change_job_state(uuid, text), public.change_job_state(uuid, text) to authenticated;

create function baas_private.send_job_message(job uuid, content text, issue_image text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  perform 1 from public.jobs j where j.id=job and j.status not in ('cancelled','completed') for update;
if not found then raise exception 'Conversation is closed' using errcode='42501'; end if;
  insert into public.messages(job_id,sender_id,sender_role,message_type,body,media_url,pre_acceptance_visible)
select j.id,actor,case when j.customer_id=actor then 'customer' else 'worker' end,
  case when issue_image is null then 'text' else 'image' end,nullif(trim(content),''),issue_image,true
from public.jobs j where j.id=job and baas_private.can_read_job(j.id,false)
and coalesce(length(trim(content)),0)<=4000
and (length(trim(content))>0 or issue_image is not null)
and (issue_image is null or (issue_image like 'issue/'||j.id::text||'/%' and exists
(select 1 from storage.objects o where o.bucket_id='job-attachments' and o.name=issue_image)))
returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.send_job_message(job uuid, content text, issue_image text default null)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.send_job_message(job, content, issue_image);
$$;
revoke execute on function baas_private.send_job_message(uuid, text, text), public.send_job_message(uuid, text, text) from public, anon, authenticated;
grant execute on function baas_private.send_job_message(uuid, text, text), public.send_job_message(uuid, text, text) to authenticated;

create function baas_private.create_job_approval(job uuid, rate numeric, materials numeric, hours numeric, explanation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  perform 1 from public.jobs j where j.id=job and j.status in ('open','pending_approval','accepted')
and baas_private.owns_approved_worker(j.worker_id) for update;
if not found then raise exception 'Job approval is unavailable' using errcode='42501'; end if;
update public.job_approvals set status='superseded' where job_id=job and status='pending';
insert into public.job_approvals(job_id,worker_id,customer_id,proposed_hourly_rate_lkr,upfront_material_amount_lkr,estimated_hours,notes)
select j.id,j.worker_id,j.customer_id,rate,materials,hours,trim(explanation)
from public.jobs j where j.id=job and rate>0 and materials>=0 and hours>0 and length(trim(explanation))<=4000
returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.create_job_approval(job uuid, rate numeric, materials numeric, hours numeric, explanation text)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.create_job_approval(job, rate, materials, hours, explanation);
$$;
revoke execute on function baas_private.create_job_approval(uuid, numeric, numeric, numeric, text), public.create_job_approval(uuid, numeric, numeric, numeric, text) from public, anon, authenticated;
grant execute on function baas_private.create_job_approval(uuid, numeric, numeric, numeric, text), public.create_job_approval(uuid, numeric, numeric, numeric, text) to authenticated;

create function baas_private.respond_job_approval(approval uuid, decision text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  perform 1 from public.jobs j join public.job_approvals a on a.job_id=j.id
where a.id=approval and j.customer_id=actor and a.customer_id=j.customer_id and a.worker_id=j.worker_id
and j.status in ('open','pending_approval','accepted') for update of j;
if not found then raise exception 'Job approval is unavailable' using errcode='42501'; end if;
update public.job_approvals a set status=decision,responded_at=now() where a.id=approval and a.status='pending'
and decision in ('approved','declined') returning a.id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.respond_job_approval(approval uuid, decision text)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.respond_job_approval(approval, decision);
$$;
revoke execute on function baas_private.respond_job_approval(uuid, text), public.respond_job_approval(uuid, text) from public, anon, authenticated;
grant execute on function baas_private.respond_job_approval(uuid, text), public.respond_job_approval(uuid, text) to authenticated;

create function baas_private.submit_job_review(job uuid, stars integer, feedback text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  insert into public.reviews(job_id,customer_id,worker_id,rating,comment)
select j.id,j.customer_id,j.worker_id,stars,nullif(trim(feedback),'') from public.jobs j
where j.id=job and j.customer_id=actor and j.worker_id is not null and j.status='completed'
and stars between 1 and 5 and coalesce(length(trim(feedback)),0)<=4000
on conflict(job_id) do nothing returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.submit_job_review(job uuid, stars integer, feedback text)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.submit_job_review(job, stars, feedback);
$$;
revoke execute on function baas_private.submit_job_review(uuid, integer, text), public.submit_job_review(uuid, integer, text) from public, anon, authenticated;
grant execute on function baas_private.submit_job_review(uuid, integer, text), public.submit_job_review(uuid, integer, text) to authenticated;

create function baas_private.update_worker_profile(worker uuid, biography text, work_area text, available boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  update public.workers w set bio=trim(biography),location_area=trim(work_area),is_available=available
where w.id=worker and baas_private.owns_approved_worker(w.id) and length(trim(biography)) between 1 and 4000
and length(trim(work_area)) between 1 and 120 and available is not null returning w.id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.update_worker_profile(worker uuid, biography text, work_area text, available boolean)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.update_worker_profile(worker, biography, work_area, available);
$$;
revoke execute on function baas_private.update_worker_profile(uuid, text, text, boolean), public.update_worker_profile(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function baas_private.update_worker_profile(uuid, text, text, boolean), public.update_worker_profile(uuid, text, text, boolean) to authenticated;

create function baas_private.reschedule_customer_job(job uuid, appointment timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  update public.jobs j set scheduled_for=appointment
where j.id=job and j.customer_id=actor and j.status in ('open','pending_approval')
and appointment>now() returning j.id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

create function public.reschedule_customer_job(job uuid, appointment timestamptz)
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.reschedule_customer_job(job, appointment);
$$;
revoke execute on function baas_private.reschedule_customer_job(uuid, timestamptz), public.reschedule_customer_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function baas_private.reschedule_customer_job(uuid, timestamptz), public.reschedule_customer_job(uuid, timestamptz) to authenticated;

commit;
