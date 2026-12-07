begin;

-- Phase 0A release 4 is required. Legacy jobs keep their existing states and RPCs.
do $$
begin
  if to_regprocedure('baas_private.current_profile_id()') is null
     or to_regprocedure('baas_private.owns_approved_worker(uuid)') is null then
    raise exception 'Apply the Phase 0A identity and private-access release first';
  end if;
  if exists (
    select 1 from (values ('anon'), ('authenticated')) as r(name)
    cross join (values ('public.jobs'), ('public.messages'), ('public.job_approvals')) as t(name)
    where has_any_column_privilege(r.name, t.name, 'INSERT, UPDATE')
       or has_table_privilege(r.name, t.name, 'DELETE, TRUNCATE')
  ) then
    raise exception 'Review unexpected client write grants on existing jobs, messages or approvals';
  end if;
  if exists (
    select 1 from (values ('anon'), ('authenticated')) as r(name)
    cross join (values ('address'), ('photo_urls'), ('description'), ('payment_status')) as c(name)
    where has_column_privilege(r.name, 'public.jobs', c.name, 'SELECT')
  ) then
    raise exception 'Review unexpected client reads of private job fields';
  end if;
  if exists (
    select 1 from pg_catalog.pg_policies where schemaname = 'public'
      and tablename in ('jobs', 'messages')
      and (tablename, policyname) not in (('jobs', 'job_participants'), ('messages', 'private_job_messages'))
  ) or not exists (
    select 1 from pg_catalog.pg_policies where schemaname = 'public'
      and tablename = 'jobs' and policyname = 'job_participants'
  ) or not exists (
    select 1 from pg_catalog.pg_policies where schemaname = 'public'
      and tablename = 'messages' and policyname = 'private_job_messages'
  ) or exists (
    select 1 from pg_catalog.pg_class where oid in ('public.jobs'::regclass, 'public.messages'::regclass)
      and not relrowsecurity
  ) then
    raise exception 'Review the deployed job and message policies before enabling direct requests';
  end if;
end;
$$;

alter table public.jobs
  add column is_direct_request boolean not null default false,
  add column request_worker_name text,
  add column worker_accepted_at timestamptz,
  add column rejection_reason text,
  add column shared_issue_photos text[] not null default '{}',
  drop constraint jobs_status_check,
  add constraint jobs_status_check check (
    (not is_direct_request and status in (
      'open', 'pending_approval', 'accepted', 'in_progress', 'awaiting_completion', 'completed', 'cancelled'
    )) or (is_direct_request and booking_type = 'direct' and status in (
      'discussing', 'awaiting_deposit', 'confirmed', 'in_progress', 'awaiting_customer_confirmation',
      'awaiting_balance', 'completed', 'cancelled', 'rejected'
    ) and request_worker_name is not null and (
      worker_accepted_at is not null or status in ('discussing', 'rejected', 'cancelled')
    ) and (status <> 'rejected' or worker_accepted_at is null))
  );

grant select (is_direct_request, request_worker_name, worker_accepted_at, rejection_reason, shared_issue_photos)
  on public.jobs to authenticated;

create policy direct_job_participant_boundary on public.jobs as restrictive for select to authenticated
  using (not is_direct_request or customer_id = (select baas_private.current_profile_id())
    or baas_private.owns_approved_worker(worker_id));
create policy direct_job_anon_boundary on public.jobs as restrictive for select to anon
  using (not is_direct_request);

create index jobs_direct_customer_updated_idx on public.jobs (customer_id, updated_at desc, id desc)
  where is_direct_request;
create index jobs_direct_worker_updated_idx on public.jobs (worker_id, updated_at desc, id desc)
  where is_direct_request;

-- A quote's terms and version are immutable. Its decision remains visible in history.
create table public.booking_quotations (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  version integer not null check (version > 0),
  total_lkr numeric(10, 2) not null check (total_lkr > 0 and total_lkr < 'NaN'::numeric),
  work_description text not null check (char_length(work_description) between 1 and 4000),
  duration_minutes integer not null check (duration_minutes between 1 and 525600),
  proposed_schedule timestamptz,
  notes text check (char_length(notes) <= 4000),
  decision text check (decision in ('accepted', 'declined')),
  responded_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (job_id, version),
  check ((decision is null) = (responded_at is null))
);

create table public.booking_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null check (actor_role in ('customer', 'worker', 'system')),
  action text not null,
  previous_status text,
  status text not null,
  quotation_id uuid references public.booking_quotations(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index booking_events_job_created_idx on public.booking_events (job_id, created_at, id);
create index booking_events_actor_idx on public.booking_events (actor_id);
create index booking_events_quotation_idx on public.booking_events (quotation_id);

create table baas_private.direct_booking_operations (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  operation_id uuid not null,
  job_id uuid not null references public.jobs(id) on delete cascade,
  action text not null,
  input_digest bytea not null,
  result_id uuid not null,
  primary key (actor_id, operation_id)
);
create index direct_booking_operations_job_idx on baas_private.direct_booking_operations (job_id);
alter table baas_private.direct_booking_operations enable row level security;
revoke all on baas_private.direct_booking_operations from public, anon, authenticated;

alter table public.booking_quotations enable row level security;
alter table public.booking_events enable row level security;
revoke all on public.booking_quotations, public.booking_events from public, anon, authenticated;
grant select on public.booking_quotations to authenticated;
grant select (id, job_id, actor_role, action, previous_status, status, quotation_id, created_at)
  on public.booking_events to authenticated;

create policy direct_quotation_participants on public.booking_quotations for select to authenticated
  using (baas_private.can_read_job(job_id, false));
create policy direct_event_participants on public.booking_events for select to authenticated
  using (baas_private.can_read_job(job_id, false));

create or replace function baas_private.can_read_job(target_job_id uuid, include_private_details boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs j where j.id = target_job_id and (
      j.customer_id = (select baas_private.current_profile_id())
      or (baas_private.owns_approved_worker(j.worker_id) and (
        not include_private_details
        or case when j.is_direct_request
          then j.status in ('confirmed', 'in_progress', 'awaiting_customer_confirmation', 'awaiting_balance', 'completed')
          else j.status in ('accepted', 'in_progress', 'awaiting_completion', 'completed') end
      ))
    )
  );
$$;

-- Keep legacy mutation endpoints scoped to their original workflow.
create or replace function baas_private.change_job_state(job uuid, action text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode = '42501'; end if;
  update public.jobs j set status = case action when 'accept' then 'accepted' when 'start' then 'in_progress'
    when 'finish' then 'awaiting_completion' when 'confirm' then 'completed' else 'cancelled' end,
    completed_at = case when action = 'confirm' then now() else j.completed_at end
  where j.id = job and not j.is_direct_request and (
    (j.customer_id = actor and ((action = 'cancel' and j.status in ('open','pending_approval','accepted'))
      or (action = 'confirm' and j.status = 'awaiting_completion')))
    or (baas_private.owns_approved_worker(j.worker_id) and (
      (action in ('accept','reject') and j.status in ('open','pending_approval'))
      or (action = 'start' and j.status = 'accepted') or (action = 'finish' and j.status = 'in_progress'))))
  returning j.id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode = '42501'; end if;
  return result;
end;
$$;

create or replace function baas_private.send_job_message(job uuid, content text, issue_image text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode = '42501'; end if;
  perform 1 from public.jobs j where j.id = job and not j.is_direct_request
    and j.status not in ('cancelled','completed') and baas_private.can_read_job(j.id, false) for update;
  if not found then raise exception 'Conversation is closed' using errcode = '42501'; end if;
  insert into public.messages(job_id, sender_id, sender_role, message_type, body, media_url, pre_acceptance_visible)
  select j.id, actor, case when j.customer_id = actor then 'customer' else 'worker' end,
    case when issue_image is null then 'text' else 'image' end, nullif(trim(content), ''), issue_image, true
  from public.jobs j where j.id = job and coalesce(length(trim(content)), 0) <= 4000
    and (length(trim(content)) > 0 or issue_image is not null)
    and (issue_image is null or (issue_image like 'issue/' || j.id::text || '/%' and exists (
      select 1 from storage.objects o where o.bucket_id = 'job-attachments' and o.name = issue_image)))
  returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode = '42501'; end if;
  return result;
end;
$$;

-- Upload drafts to an account-owned path. The assigned worker can read only
-- objects committed to a request. Private buckets retain safe access even if
-- the host has additional permissive Storage policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('direct-request-photos', 'direct-request-photos', false, 5242880, array['image/jpeg']);

create function baas_private.owns_direct_photo_path(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select object_name ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpg$'
    and exists (select 1 from public.profiles p where p.id = (select baas_private.current_profile_id())
      and p.id::text = split_part(object_name, '/', 1) and p.role = 'customer'
      and p.role_selected and p.onboarding_completed);
$$;

create function baas_private.can_read_direct_photo(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when split_part(object_name, '/', 2) ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    then baas_private.owns_direct_photo_path(object_name) or exists (
      select 1 from public.jobs j where j.id = split_part(object_name, '/', 2)::uuid
        and j.is_direct_request and object_name = any(j.shared_issue_photos)
        and baas_private.can_read_job(j.id, false))
    else false end;
$$;

revoke execute on function baas_private.owns_direct_photo_path(text), baas_private.can_read_direct_photo(text)
  from public, anon, authenticated;
grant execute on function baas_private.owns_direct_photo_path(text), baas_private.can_read_direct_photo(text)
  to authenticated;

create policy direct_photo_anon_boundary on storage.objects as restrictive for select to anon
  using (bucket_id <> 'direct-request-photos');
create policy direct_photo_read_boundary on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'direct-request-photos' or baas_private.can_read_direct_photo(name));
create policy direct_photo_participant_read on storage.objects for select to authenticated
  using (bucket_id = 'direct-request-photos' and baas_private.can_read_direct_photo(name));
create policy direct_photo_anon_upload_boundary on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'direct-request-photos');
create policy direct_photo_upload_boundary on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'direct-request-photos' or baas_private.owns_direct_photo_path(name));
create policy direct_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'direct-request-photos' and baas_private.owns_direct_photo_path(name));
create policy direct_photo_immutable on storage.objects as restrictive for update to public
  using (bucket_id <> 'direct-request-photos') with check (bucket_id <> 'direct-request-photos');
create policy direct_photo_delete_boundary on storage.objects as restrictive for delete to public
  using (bucket_id <> 'direct-request-photos');

create function baas_private.create_direct_booking(
  request_id uuid, target_worker uuid, brief text, approximate_area text,
  exact_address text, appointment timestamptz, issue_photos text[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  existing public.jobs%rowtype;
  listing record;
  photos text[] := coalesce(issue_photos, '{}'::text[]);
  photo text;
  prior baas_private.direct_booking_operations%rowtype;
  input_digest bytea;
begin
  if actor is null or not exists (select 1 from public.profiles p where p.id = actor
      and p.role = 'customer' and p.role_selected and p.onboarding_completed) then
    raise exception 'A linked customer profile is required' using errcode = '42501';
  end if;
  if request_id is null or target_worker is null or coalesce(char_length(trim(brief)), 0) not between 1 and 4000
    or coalesce(char_length(trim(approximate_area)), 0) not between 1 and 120
    or coalesce(char_length(trim(exact_address)), 0) not between 5 and 500
    or lower(trim(approximate_area)) = lower(trim(exact_address))
    or (appointment is not null and not isfinite(appointment))
    or coalesce(array_ndims(photos), 1) <> 1 or cardinality(photos) > 10
    or cardinality(photos) <> (select count(distinct path) from unnest(photos) as paths(path)) then
    raise exception 'Invalid booking details' using errcode = '22023';
  end if;

  -- Serialize retries and equivalent active requests submitted from separate devices.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || target_worker::text, 0));
  input_digest := sha256(convert_to(jsonb_build_array(target_worker, trim(brief), trim(approximate_area),
    trim(exact_address), extract(epoch from appointment), photos)::text, 'UTF8'));
  select o.* into prior from baas_private.direct_booking_operations o
    where o.actor_id = actor and o.operation_id = request_id;
  if found then
    if prior.action = 'request_created' and prior.input_digest = input_digest then
      return prior.result_id;
    end if;
    raise exception 'Request key already in use' using errcode = '22023';
  end if;

  foreach photo in array photos loop
    if not baas_private.owns_direct_photo_path(photo) or split_part(photo, '/', 2) <> request_id::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'direct-request-photos' and o.name = photo) then
      raise exception 'Issue photo is unavailable' using errcode = '42501';
    end if;
  end loop;

  if cardinality(photos) = 0 then
    select j.* into existing from public.jobs j where j.customer_id = actor and j.worker_id = target_worker
      and j.is_direct_request and j.status not in ('cancelled', 'rejected', 'completed')
      and j.issue_description = trim(brief) and j.area = trim(approximate_area) and j.address = trim(exact_address)
      and j.scheduled_for is not distinct from appointment and cardinality(j.shared_issue_photos) = 0
      order by j.created_at desc limit 1 for update;
    if found then
      insert into baas_private.direct_booking_operations values (actor, request_id, existing.id, 'request_created', input_digest, existing.id);
      return existing.id;
    end if;
  end if;

  select w.category_id, w.full_name, c.name as category_name, w.hourly_rate_lkr into listing
  from public.worker_directory w join public.service_categories c on c.id = w.category_id
  where w.id = target_worker and w.is_available;
  if not found then raise exception 'Worker unavailable' using errcode = '42501'; end if;
  if appointment is not null and appointment <= now() then
    raise exception 'Appointment must be in the future' using errcode = '22023';
  end if;

  insert into public.jobs (id, customer_id, worker_id, category_id, title, description, issue_description,
    address, area, scheduled_for, hourly_rate_lkr, status, is_direct_request, request_worker_name, shared_issue_photos)
  values (request_id, actor, target_worker, listing.category_id, listing.category_name, trim(brief), trim(brief),
    trim(exact_address), trim(approximate_area), appointment, listing.hourly_rate_lkr, 'discussing', true,
    listing.full_name, photos);
  insert into public.booking_events (job_id, actor_id, actor_role, action, status)
  values (request_id, actor, 'customer', 'request_created', 'discussing');
  insert into baas_private.direct_booking_operations values (actor, request_id, request_id, 'request_created', input_digest, request_id);
  -- The job ID is also the conversation ID used by the existing messages table.
  return request_id;
end;
$$;

create function public.create_direct_booking(
  request_id uuid, target_worker uuid, brief text, approximate_area text,
  exact_address text, appointment timestamptz, issue_photos text[]
) returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.create_direct_booking(request_id, target_worker, brief, approximate_area, exact_address, appointment, issue_photos);
$$;

create function baas_private.act_on_direct_booking(booking uuid, mutation_id uuid, action text, payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  actor_role text;
  booking_row public.jobs%rowtype;
  prior baas_private.direct_booking_operations%rowtype;
  latest_quote public.booking_quotations%rowtype;
  quotation_id uuid;
  next_status text;
  content text := nullif(trim(payload->>'content'), '');
  price numeric;
  duration integer;
  schedule timestamptz;
  work text;
  notes text;
  input_digest bytea := sha256(convert_to(coalesce(payload, '{}'::jsonb)::text, 'UTF8'));
  event_id uuid;
begin
  if actor is null or mutation_id is null or action is null then
    raise exception 'A linked profile and action key are required' using errcode = '42501';
  end if;
  select p.role into actor_role from public.profiles p where p.id = actor and p.role_selected and p.onboarding_completed;
  select j.* into booking_row from public.jobs j where j.id = booking and j.is_direct_request
    and ((actor_role = 'customer' and j.customer_id = actor)
      or (actor_role = 'worker' and baas_private.owns_approved_worker(j.worker_id)))
    for update;
  if not found or booking_row.worker_id is null then
    raise exception 'Booking unavailable' using errcode = '42501';
  end if;

  if action = 'send_message' then
    if exists (select 1 from public.messages m where m.id = mutation_id
        and m.job_id = booking and m.sender_id = actor and m.body = content) then
      return mutation_id;
    end if;
    if booking_row.status in ('rejected', 'cancelled', 'completed') then
      raise exception 'Conversation is closed' using errcode = '55000';
    end if;
    if content is null or char_length(content) > 4000 then
      raise exception 'Invalid message' using errcode = '22023';
    end if;
    insert into public.messages (id, job_id, sender_id, sender_role, body, pre_acceptance_visible)
    values (mutation_id, booking, actor, actor_role, content, true);
    update public.jobs set updated_at = now() where id = booking;
    return mutation_id;
  end if;

  select o.* into prior from baas_private.direct_booking_operations o
    where o.actor_id = actor and o.operation_id = mutation_id;
  if found then
    if prior.job_id = booking and prior.action = action and prior.input_digest = input_digest then
      return prior.result_id;
    end if;
    raise exception 'Action key already in use' using errcode = '22023';
  end if;

  next_status := booking_row.status;
  case action
    when 'accept_request' then
      if actor_role <> 'worker' or next_status <> 'discussing' or booking_row.worker_accepted_at is not null then
        raise exception 'Request can no longer be accepted' using errcode = '55000';
      end if;
      update public.jobs set worker_accepted_at = clock_timestamp() where id = booking;
    when 'reject_request' then
      if actor_role <> 'worker' or next_status <> 'discussing' or booking_row.worker_accepted_at is not null then
        raise exception 'Request can no longer be rejected' using errcode = '55000';
      end if;
      if char_length(content) > 1000 then raise exception 'Reason too long' using errcode = '22023'; end if;
      next_status := 'rejected';
      update public.jobs set rejection_reason = content where id = booking;
    when 'cancel_request' then
      if actor_role <> 'customer' or next_status not in ('discussing', 'awaiting_deposit') then
        raise exception 'Request can no longer be cancelled' using errcode = '55000';
      end if;
      next_status := 'cancelled';
    when 'submit_quotation' then
      if actor_role <> 'worker' or booking_row.worker_accepted_at is null
         or next_status not in ('discussing', 'awaiting_deposit') then
        raise exception 'Quotation cannot be submitted' using errcode = '55000';
      end if;
      price := (payload->>'total_lkr')::numeric;
      duration := (payload->>'duration_minutes')::integer;
      schedule := (payload->>'proposed_schedule')::timestamptz;
      work := trim(payload->>'work_description');
      notes := nullif(trim(payload->>'notes'), '');
      if price is null or price <= 0 or price > 99999999.99 or round(price, 2) <> price
         or coalesce(duration, 0) not between 1 and 525600 or coalesce(char_length(work), 0) not between 1 and 4000
         or char_length(notes) > 4000 or (schedule is not null and (not isfinite(schedule) or schedule <= now())) then
        raise exception 'Invalid quotation terms' using errcode = '22023';
      end if;
      select q.* into latest_quote from public.booking_quotations q where q.job_id = booking order by q.version desc limit 1;
      if latest_quote.id is not null and latest_quote.decision is distinct from 'declined'
         and latest_quote.total_lkr = price and latest_quote.duration_minutes = duration
         and latest_quote.work_description = work and latest_quote.notes is not distinct from notes
         and latest_quote.proposed_schedule is not distinct from schedule then
        quotation_id := latest_quote.id;
        insert into baas_private.direct_booking_operations values (actor, mutation_id, booking, action, input_digest, quotation_id);
        return quotation_id;
      end if;
      insert into public.booking_quotations (job_id, version, total_lkr, work_description, duration_minutes, proposed_schedule, notes)
      values (booking, coalesce(latest_quote.version, 0) + 1, price, work, duration, schedule, notes)
      returning id into quotation_id;
      next_status := 'discussing';
    when 'accept_quotation', 'decline_quotation' then
      if actor_role <> 'customer' or next_status <> 'discussing' or booking_row.worker_accepted_at is null then
        raise exception 'Quotation cannot be answered' using errcode = '55000';
      end if;
      if action = 'accept_quotation' and not exists (
        select 1 from public.workers w join public.profiles p on p.id = w.user_id
        where w.id = booking_row.worker_id and w.is_verified and w.approved_at is not null
          and p.role = 'worker' and p.role_selected and p.onboarding_completed
      ) then
        raise exception 'Assigned worker is unavailable' using errcode = '55000';
      end if;
      select q.* into latest_quote from public.booking_quotations q where q.job_id = booking order by q.version desc limit 1;
      if latest_quote.id is null or latest_quote.id is distinct from (payload->>'quotation_id')::uuid
         or latest_quote.decision is not null then
        raise exception 'Only the latest pending quotation can be answered' using errcode = '55000';
      end if;
      quotation_id := latest_quote.id;
      update public.booking_quotations set decision = case when action = 'accept_quotation' then 'accepted' else 'declined' end,
        responded_at = clock_timestamp() where id = quotation_id;
      if action = 'accept_quotation' then next_status := 'awaiting_deposit'; end if;
    when 'start_work' then
      if actor_role <> 'worker' or next_status <> 'confirmed' then
        raise exception 'Confirmed booking required' using errcode = '55000';
      end if;
      next_status := 'in_progress';
      update public.jobs set arrived_at = clock_timestamp() where id = booking;
    when 'finish_work' then
      if actor_role <> 'worker' or next_status <> 'in_progress' then
        raise exception 'Work is not in progress' using errcode = '55000';
      end if;
      next_status := 'awaiting_customer_confirmation';
    when 'confirm_work' then
      if actor_role <> 'customer' or next_status <> 'awaiting_customer_confirmation' then
        raise exception 'Worker must finish work first' using errcode = '55000';
      end if;
      next_status := 'awaiting_balance';
    else
      raise exception 'Unknown booking action' using errcode = '22023';
  end case;

  -- Confirmation and completion are reserved for the later payment phase.
  update public.jobs set status = next_status where id = booking;
  insert into public.booking_events (job_id, actor_id, actor_role, action, previous_status, status, quotation_id)
  values (booking, actor, actor_role, action, booking_row.status, next_status, quotation_id) returning id into event_id;
  insert into baas_private.direct_booking_operations values (actor, mutation_id, booking, action, input_digest, coalesce(quotation_id, event_id));
  return coalesce(quotation_id, event_id);
end;
$$;

create function public.act_on_direct_booking(booking uuid, mutation_id uuid, action text, payload jsonb default '{}')
returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.act_on_direct_booking(booking, mutation_id, action, payload);
$$;

-- The booking and its quote versions are read from the same database snapshot.
create function public.get_direct_booking(booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('job', to_jsonb(j),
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

revoke execute on function baas_private.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]),
  public.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]),
  baas_private.act_on_direct_booking(uuid, uuid, text, jsonb), public.act_on_direct_booking(uuid, uuid, text, jsonb),
  public.get_direct_booking(uuid) from public, anon, authenticated;
grant execute on function baas_private.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]),
  public.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]),
  baas_private.act_on_direct_booking(uuid, uuid, text, jsonb), public.act_on_direct_booking(uuid, uuid, text, jsonb),
  public.get_direct_booking(uuid) to authenticated;

commit;
