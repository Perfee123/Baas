begin;

-- Preserve the Phase 2 lifecycle and add a payment-blocking dispute state for direct requests.
alter table public.jobs
  drop constraint jobs_status_check,
  add constraint jobs_status_check check (
    (not is_direct_request and status in (
      'open', 'pending_approval', 'accepted', 'in_progress', 'awaiting_completion', 'completed', 'cancelled'
    )) or (is_direct_request and booking_type = 'direct' and status in (
      'discussing', 'awaiting_deposit', 'confirmed', 'in_progress', 'awaiting_customer_confirmation',
      'awaiting_balance', 'completed', 'cancelled', 'rejected', 'disputed'
    ) and request_worker_name is not null and (
      worker_accepted_at is not null or status in ('discussing', 'rejected', 'cancelled')
    ) and (status <> 'rejected' or worker_accepted_at is null))
  );
alter table public.jobs
  drop constraint jobs_payment_status_check,
  add constraint jobs_payment_status_check check (
    payment_status in ('unpaid', 'upfront_paid', 'paid', 'cash_deposited')
    or (is_direct_request and payment_status = 'partially_paid')
  );

-- Store each version's fixed deposit alongside its immutable quotation total.
alter table public.booking_quotations
  add column deposit_minor_units bigint check (deposit_minor_units > 0 and deposit_minor_units < total_lkr * 100);

-- Only carry forward fixed terms that were already present on the booking.
update public.booking_quotations q
set deposit_minor_units = (j.upfront_requested_lkr * 100)::bigint
from public.jobs j
where j.id = q.job_id and j.upfront_requested_lkr > 0 and j.upfront_requested_lkr < q.total_lkr
  and q.version = (select max(latest.version) from public.booking_quotations latest where latest.job_id = j.id);

create table public.simulated_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id),
  quotation_version integer not null,
  customer_id uuid not null references public.profiles(id),
  stage text not null check (stage in ('deposit', 'balance')),
  amount_minor_units bigint not null check (amount_minor_units > 0),
  outcome text not null check (outcome in ('succeeded', 'failed')),
  request_key uuid not null unique,
  is_simulated boolean not null default true check (is_simulated),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (job_id, quotation_version) references public.booking_quotations(job_id, version)
);

create unique index simulated_payments_success_stage_idx
  on public.simulated_payment_transactions (job_id, stage) where outcome = 'succeeded';
create index simulated_payments_history_idx
  on public.simulated_payment_transactions (job_id, created_at desc, id desc);
create index simulated_payments_quote_idx on public.simulated_payment_transactions (job_id, quotation_version);
create index simulated_payments_customer_idx on public.simulated_payment_transactions (customer_id);

alter table public.simulated_payment_transactions enable row level security;
revoke all on public.simulated_payment_transactions from public, anon, authenticated, service_role;
grant select (id, job_id, quotation_version, stage, amount_minor_units, outcome, is_simulated, created_at)
  on public.simulated_payment_transactions to authenticated;
create policy simulated_payment_participants on public.simulated_payment_transactions for select to authenticated
  using (baas_private.can_read_job(job_id, false));

create function baas_private.reject_simulated_payment_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Simulated payment history is append-only' using errcode = '55000';
end;
$$;
revoke execute on function baas_private.reject_simulated_payment_mutation() from public, anon, authenticated;
create trigger simulated_payment_append_only
  before update or delete or truncate on public.simulated_payment_transactions
  for each statement execute function baas_private.reject_simulated_payment_mutation();

-- Extend only quotation submission in the Phase 2 action handler.
create or replace function baas_private.act_on_direct_booking(booking uuid, mutation_id uuid, action text, payload jsonb)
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
  deposit numeric;
  deposit_minor bigint;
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
      deposit := (payload->>'deposit_lkr')::numeric;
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
      -- Older clients can keep using a valid fixed upfront amount already recorded on the job.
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

create function baas_private.simulate_booking_payment(
  booking uuid, payment_key uuid, expected_quote_version integer, payment_stage text, simulated_outcome text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  job public.jobs%rowtype;
  quote public.booking_quotations%rowtype;
  attempt public.simulated_payment_transactions%rowtype;
  payable bigint;
  next_status text;
  next_payment_status text;
begin
  if actor is null or not exists (
    select 1 from public.profiles p where p.id = actor and p.role = 'customer'
      and p.role_selected and p.onboarding_completed
  ) then
    raise exception 'A customer profile is required' using errcode = '42501';
  end if;

  if payment_key is null or expected_quote_version is null or expected_quote_version < 1
     or payment_stage is null or payment_stage not in ('deposit', 'balance')
     or simulated_outcome is null or simulated_outcome not in ('succeeded', 'failed') then
    raise exception 'Invalid simulated payment request' using errcode = '22023';
  end if;

  select j.* into job from public.jobs j
  where j.id = booking and j.is_direct_request and j.customer_id = actor
  for update;
  if not found or job.worker_id is null then
    raise exception 'Booking unavailable' using errcode = '42501';
  end if;

  if job.status in ('cancelled', 'rejected', 'disputed') then
    raise exception 'Booking is closed for payments' using errcode = '55000';
  end if;

  select p.* into attempt from public.simulated_payment_transactions p where p.request_key = payment_key;
  if found then
    if attempt.job_id = booking and attempt.customer_id = actor and attempt.quotation_version = expected_quote_version
       and attempt.stage = payment_stage and attempt.outcome = simulated_outcome then
      return jsonb_build_object('id', attempt.id, 'outcome', attempt.outcome);
    end if;
    raise exception 'Payment request key already in use' using errcode = '22023';
  end if;

  select q.* into quote from public.booking_quotations q where q.job_id = booking order by q.version desc limit 1;
  if not found or quote.decision is distinct from 'accepted' or quote.version <> expected_quote_version
     or quote.deposit_minor_units is null then
    raise exception 'An accepted current quotation with a fixed deposit is required' using errcode = '55000';
  end if;

  if payment_stage = 'deposit' then
    if job.status <> 'awaiting_deposit' or job.payment_status <> 'unpaid' then
      raise exception 'Booking is not awaiting a deposit' using errcode = '55000';
    end if;
    payable := quote.deposit_minor_units;
    next_status := 'confirmed';
    next_payment_status := 'partially_paid';
  else
    if job.status <> 'awaiting_balance' or job.payment_status <> 'partially_paid' or not exists (
      select 1 from public.simulated_payment_transactions p where p.job_id = booking and p.stage = 'deposit'
        and p.outcome = 'succeeded' and p.quotation_version = quote.version and p.amount_minor_units = quote.deposit_minor_units
    ) then
      raise exception 'Customer completion confirmation and a successful deposit are required' using errcode = '55000';
    end if;
    payable := (quote.total_lkr * 100)::bigint - quote.deposit_minor_units;
    next_status := 'completed';
    next_payment_status := 'paid';
  end if;

  insert into public.simulated_payment_transactions (job_id, quotation_version, customer_id, stage, amount_minor_units, outcome, request_key)
  values (booking, quote.version, actor, payment_stage, payable, simulated_outcome, payment_key)
  on conflict (request_key) do nothing returning * into attempt;
  if not found then
    raise exception 'Payment request key already in use' using errcode = '22023';
  end if;

  if attempt.outcome = 'succeeded' then
    update public.jobs set status = next_status, payment_status = next_payment_status where id = booking;
    insert into public.booking_events (job_id, actor_id, actor_role, action, previous_status, status, quotation_id)
    values (booking, actor, 'customer', 'simulated_' || payment_stage || '_succeeded', job.status, next_status, quote.id);
  end if;
  return jsonb_build_object('id', attempt.id, 'outcome', attempt.outcome);
end;
$$;

create function public.simulate_booking_payment(
  booking uuid, payment_key uuid, expected_quote_version integer, payment_stage text, simulated_outcome text
)
returns jsonb language sql security invoker set search_path = '' as $$
  select baas_private.simulate_booking_payment(booking, payment_key, expected_quote_version, payment_stage, simulated_outcome);
$$;

create function baas_private.direct_booking_payment_summary(booking uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', j.payment_status,
    'quotation_version', q.version,
    'total_minor_units', (q.total_lkr * 100)::bigint,
    'deposit_minor_units', q.deposit_minor_units,
    'balance_minor_units', (q.total_lkr * 100)::bigint - q.deposit_minor_units,
    'deposit_paid', exists (
      select 1 from public.simulated_payment_transactions p where p.job_id = j.id and p.quotation_version = q.version
        and p.stage = 'deposit' and p.outcome = 'succeeded'
    )
  )
  from public.jobs j
  left join lateral (
    select latest.version, latest.total_lkr, latest.deposit_minor_units, latest.decision
    from public.booking_quotations latest where latest.job_id = j.id order by latest.version desc limit 1
  ) q on q.decision = 'accepted'
  where j.id = booking and j.is_direct_request and baas_private.can_read_job(j.id, false);
$$;

revoke execute on function baas_private.simulate_booking_payment(uuid, uuid, integer, text, text),
  public.simulate_booking_payment(uuid, uuid, integer, text, text),
  baas_private.direct_booking_payment_summary(uuid) from public, anon, authenticated;
grant execute on function baas_private.simulate_booking_payment(uuid, uuid, integer, text, text),
  public.simulate_booking_payment(uuid, uuid, integer, text, text),
  baas_private.direct_booking_payment_summary(uuid) to authenticated;

create or replace function public.get_direct_booking(booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('job', to_jsonb(j),
    'payment', baas_private.direct_booking_payment_summary(j.id),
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

commit;
