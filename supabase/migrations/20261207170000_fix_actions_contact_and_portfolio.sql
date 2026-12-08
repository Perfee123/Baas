begin;

-- 1. Add customer preferred contact channel on direct bookings ('in_app' | 'phone' | 'whatsapp')
alter table public.jobs
  add column if not exists contact_preference text not null default 'in_app';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'jobs_contact_preference_check'
  ) then
    alter table public.jobs
      add constraint jobs_contact_preference_check
      check (contact_preference in ('in_app', 'phone', 'whatsapp'));
  end if;
end;
$$;

grant select (contact_preference) on public.jobs to authenticated;

-- 2. Fix act_on_direct_booking (restore bytea sha256 input_digest so accept/decline/quote/work actions work!)
create or replace function baas_private.act_on_direct_booking(
  booking uuid, mutation_id uuid, action text, payload jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  actor_role text;
  booking_row public.jobs%rowtype;
  latest_quote public.booking_quotations%rowtype;
  prior baas_private.direct_booking_operations%rowtype;
  input_digest bytea := sha256(convert_to(coalesce(payload, '{}'::jsonb)::text, 'UTF8'));
  next_status text;
  quotation_id uuid;
  event_id uuid;
  content text := nullif(trim(payload->>'content'), '');
  price numeric;
  deposit numeric;
  deposit_minor bigint;
  duration integer;
  schedule timestamptz;
  work text;
  notes text;
begin
  if actor is null or mutation_id is null or action is null then
    raise exception 'A linked profile and action key are required' using errcode = '42501';
  end if;
  select p.role into actor_role from public.profiles p
  where p.id = actor and p.role_selected and p.onboarding_completed;
  if actor_role not in ('customer', 'worker') then
    raise exception 'Only customers and workers can use direct bookings' using errcode = '42501';
  end if;

  select j.* into booking_row from public.jobs j
  where j.id = booking and j.is_direct_request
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
        raise exception 'Booking cannot be accepted now' using errcode = '55000';
      end if;
      update public.jobs set worker_accepted_at = clock_timestamp() where id = booking;
    when 'reject_request' then
      if actor_role <> 'worker' or next_status <> 'discussing' or booking_row.worker_accepted_at is not null then
        raise exception 'Booking cannot be declined now' using errcode = '55000';
      end if;
      if char_length(content) > 1000 then raise exception 'Reason is too long' using errcode = '22023'; end if;
      next_status := 'rejected';
      update public.jobs set rejection_reason = content where id = booking;
    when 'cancel_request' then
      if actor_role <> 'customer' or next_status not in ('discussing', 'awaiting_deposit') then
        raise exception 'Booking can no longer be cancelled' using errcode = '55000';
      end if;
      next_status := 'cancelled';
    when 'submit_quotation' then
      if actor_role <> 'worker' or next_status not in ('discussing', 'awaiting_deposit')
         or booking_row.worker_accepted_at is null then
        raise exception 'Quotation cannot be submitted now' using errcode = '55000';
      end if;
      price := nullif(trim(payload->>'total_lkr'), '')::numeric;
      deposit := nullif(trim(payload->>'deposit_lkr'), '')::numeric;
      duration := nullif(trim(payload->>'duration_minutes'), '')::integer;
      schedule := nullif(trim(payload->>'proposed_schedule'), '')::timestamptz;
      work := trim(coalesce(payload->>'work_description', ''));
      notes := nullif(trim(payload->>'notes'), '');
      if price is null or price <= 0 or price > 99999999.99 or round(price, 2) <> price
         or coalesce(duration, 0) not between 1 and 525600 or coalesce(char_length(work), 0) not between 1 and 4000
         or char_length(notes) > 4000 or (schedule is not null and (not isfinite(schedule) or schedule <= now())) then
        raise exception 'Invalid quotation terms' using errcode = '22023';
      end if;
      if deposit is not null and (deposit <= 0 or deposit >= price or round(deposit, 2) <> deposit) then
        raise exception 'The fixed deposit must be positive and below the quotation total' using errcode = '22023';
      end if;
      if deposit is null and booking_row.upfront_requested_lkr > 0 and booking_row.upfront_requested_lkr < price then
        deposit := booking_row.upfront_requested_lkr;
      end if;
      deposit_minor := (deposit * 100)::bigint;
      select q.* into latest_quote from public.booking_quotations q where q.job_id = booking order by q.version desc limit 1;
      if latest_quote.id is not null and latest_quote.decision is distinct from 'declined'
         and latest_quote.deposit_minor_units is not distinct from deposit_minor
         and latest_quote.total_lkr = price and latest_quote.duration_minutes = duration
         and latest_quote.work_description = work and latest_quote.notes is not distinct from notes
         and latest_quote.proposed_schedule is not distinct from schedule then
        quotation_id := latest_quote.id;
        insert into baas_private.direct_booking_operations values (actor, mutation_id, booking, action, input_digest, quotation_id);
        return quotation_id;
      end if;
      insert into public.booking_quotations (job_id, version, total_lkr, work_description, duration_minutes, proposed_schedule, notes, deposit_minor_units)
      values (booking, coalesce(latest_quote.version, 0) + 1, price, work, duration, schedule, notes, deposit_minor)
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

  update public.jobs set status = next_status where id = booking;
  insert into public.booking_events (job_id, actor_id, actor_role, action, previous_status, status, quotation_id)
  values (booking, actor, actor_role, action, booking_row.status, next_status, quotation_id) returning id into event_id;
  insert into baas_private.direct_booking_operations values (actor, mutation_id, booking, action, input_digest, coalesce(quotation_id, event_id));
  return coalesce(quotation_id, event_id);
end;
$$;

-- 3. Update create_direct_booking to accept optional contact_pref ('in_app' | 'phone' | 'whatsapp')
drop function if exists public.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]);
drop function if exists baas_private.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[]);

create or replace function baas_private.create_direct_booking(
  request_id uuid, target_worker uuid, brief text, approximate_area text,
  exact_address text, appointment timestamptz, issue_photos text[],
  contact_pref text default 'in_app'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  existing public.jobs%rowtype;
  listing record;
  photos text[] := coalesce(issue_photos, '{}'::text[]);
  photo text;
  prior baas_private.direct_booking_operations%rowtype;
  input_digest bytea;
  clean_contact text := case
    when lower(coalesce(contact_pref, 'in_app')) in ('phone', 'whatsapp', 'in_app')
      then lower(coalesce(contact_pref, 'in_app'))
    else 'in_app'
  end;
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
    address, area, scheduled_for, hourly_rate_lkr, status, is_direct_request, request_worker_name, shared_issue_photos, contact_preference)
  values (request_id, actor, target_worker, listing.category_id, listing.category_name, trim(brief), trim(brief),
    trim(exact_address), trim(approximate_area), appointment, listing.hourly_rate_lkr, 'discussing', true,
    listing.full_name, photos, clean_contact);
  insert into public.booking_events (job_id, actor_id, actor_role, action, status)
  values (request_id, actor, 'customer', 'request_created', 'discussing');
  insert into baas_private.direct_booking_operations values (actor, request_id, request_id, 'request_created', input_digest, request_id);
  return request_id;
end;
$$;

create or replace function public.create_direct_booking(
  request_id uuid, target_worker uuid, brief text, approximate_area text,
  exact_address text, appointment timestamptz, issue_photos text[],
  contact_pref text default 'in_app'
) returns uuid language sql security invoker set search_path = '' as $$
  select baas_private.create_direct_booking(request_id, target_worker, brief, approximate_area, exact_address, appointment, issue_photos, contact_pref);
$$;

revoke execute on function
  baas_private.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[], text),
  public.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[], text)
from public, anon, authenticated;

grant execute on function
  baas_private.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[], text),
  public.create_direct_booking(uuid, uuid, text, text, text, timestamptz, text[], text)
to authenticated;

-- 4. Expose customer contact preference & post-acceptance phone to worker inside direct_booking_customer_profile + get_direct_booking
create or replace function baas_private.direct_booking_customer_profile(target_job_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when baas_private.can_read_job(target_job_id, false) then (
    select jsonb_build_object(
      'full_name', p.full_name,
      'avatar_url', p.avatar_url,
      'area', j.area,
      'contact_preference', j.contact_preference,
      'phone', case when j.worker_accepted_at is not null then p.phone else null end,
      'member_since', p.created_at,
      'completed_bookings', (
        select count(*) from public.jobs cj
        where cj.customer_id = p.id and cj.status = 'completed'
      )
    )
    from public.jobs j
    join public.profiles p on p.id = j.customer_id
    where j.id = target_job_id
  ) else null end;
$$;

create or replace function public.get_direct_booking(booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('job', to_jsonb(j),
    'payment', baas_private.direct_booking_payment_summary(j.id),
    'customer_profile', baas_private.direct_booking_customer_profile(j.id),
    'worker_profile', baas_private.direct_booking_worker_profile(j.id),
    'address', (select d.address from public.get_job_private_details(j.id) d),
    'review', (select jsonb_build_object('id', r.id, 'rating', r.rating, 'comment', r.comment, 'created_at', r.created_at)
      from public.reviews r where r.job_id = j.id limit 1),
    'quotations', coalesce((select jsonb_agg(to_jsonb(q) order by q.version desc)
      from public.booking_quotations q where q.job_id = j.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc, e.id desc) from (
      select id, actor_role, action, previous_status, status, quotation_id, created_at
      from public.booking_events where job_id = j.id order by created_at desc, id desc limit 100
    ) e), '[]'::jsonb))
  from (select id, worker_id, customer_id, title, request_worker_name, issue_description, area,
      scheduled_for, status, worker_accepted_at, rejection_reason, shared_issue_photos,
      contact_preference, arrived_at, updated_at
    from public.jobs where id = booking and is_direct_request) j;
$$;

-- 5. Dedicated Past Work Portfolio save RPC (so workers can update photos directly from Profile -> Past work photos)
create or replace function baas_private.save_worker_portfolio(
  portfolio text[],
  portfolio_meta jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  work_record public.workers;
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

  update public.workers w set
    portfolio_urls = coalesce(portfolio, '{}'::text[]),
    portfolio_items = case
      when portfolio_meta is not null and jsonb_typeof(portfolio_meta) = 'array' then portfolio_meta
      else w.portfolio_items
    end
  where w.id = work_record.id;
end;
$$;

create or replace function public.save_worker_portfolio(
  portfolio text[],
  portfolio_meta jsonb default null
) returns void
language sql security invoker set search_path = '' as $$
  select baas_private.save_worker_portfolio(portfolio, portfolio_meta);
$$;

revoke execute on function
  baas_private.save_worker_portfolio(text[], jsonb),
  public.save_worker_portfolio(text[], jsonb)
from public, anon, authenticated;
grant execute on function
  baas_private.save_worker_portfolio(text[], jsonb),
  public.save_worker_portfolio(text[], jsonb)
to authenticated;

commit;
