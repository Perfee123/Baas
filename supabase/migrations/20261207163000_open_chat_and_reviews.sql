begin;

-- 1. Keep direct booking conversations open after completion/cancellation/rejection
--    and keep non-direct gig chats open too so customer and worker can always follow up.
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
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if mutation_id is null then raise exception 'Action key is required' using errcode = '22023'; end if;
  select role into actor_role from public.profiles where id = actor;
  if actor_role not in ('customer', 'worker') then
    raise exception 'Only customers and workers can use direct bookings' using errcode = '42501';
  end if;

  select j.* into booking_row from public.jobs j
  where j.id = booking and j.is_direct_request and j.booking_type = 'direct'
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
      price := (payload->>'total_lkr')::numeric;
      deposit := nullif(trim(payload->>'deposit_lkr'), '')::numeric;
      duration := (payload->>'duration_minutes')::integer;
      schedule := (payload->>'proposed_schedule')::timestamptz;
      work := trim(payload->>'work_description');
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

create or replace function baas_private.send_job_message(job uuid, content text, issue_image text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := baas_private.current_profile_id(); result uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  perform 1 from public.jobs j where j.id = job and not j.is_direct_request
    and baas_private.can_read_job(j.id, false) for update;
  if not found then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  insert into public.messages(job_id, sender_id, sender_role, message_type, body, media_url, pre_acceptance_visible)
  select j.id, actor, case when j.customer_id = actor then 'customer' else 'worker' end,
    case when issue_image is null then 'text' else 'image' end, nullif(trim(content), ''), issue_image, true
  from public.jobs j where j.id = job and coalesce(length(trim(content)), 0) <= 4000
    and (length(trim(content)) > 0 or issue_image is not null)
    and (issue_image is null or (issue_image like 'issue/' || j.id::text || '/%' and exists (
      select 1 from storage.objects o where o.bucket_id = 'job-attachments' and o.name = issue_image)))
  returning id into result;
  if result is null then raise exception 'Action unavailable for this record or input' using errcode='42501'; end if;
  return result;
end;
$$;

-- 2. Allow customers to review once work is confirmed done (awaiting_balance or completed)
--    and update the worker's cached rating + completed_jobs cleanly.
create or replace function baas_private.submit_job_review(job uuid, stars integer, feedback text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  result uuid;
  target_worker uuid;
begin
  if actor is null then raise exception 'A linked profile is required' using errcode='42501'; end if;
  insert into public.reviews(job_id, customer_id, worker_id, rating, comment)
  select j.id, j.customer_id, j.worker_id, stars, nullif(trim(feedback), '')
  from public.jobs j
  where j.id = job
    and j.customer_id = actor
    and j.worker_id is not null
    and j.status in ('awaiting_balance', 'completed')
    and stars between 1 and 5
    and coalesce(length(trim(feedback)), 0) <= 4000
  on conflict(job_id) do nothing
  returning id, worker_id into result, target_worker;
  if result is null then
    raise exception 'Action unavailable for this record or input' using errcode='42501';
  end if;
  update public.workers w
  set rating = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.worker_id = target_worker), w.rating)
  where w.id = target_worker;
  return result;
end;
$$;

-- 3. Include customer review inside get_direct_booking snapshot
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
      scheduled_for, status, worker_accepted_at, rejection_reason, shared_issue_photos, updated_at
    from public.jobs where id = booking and is_direct_request) j;
$$;

commit;
