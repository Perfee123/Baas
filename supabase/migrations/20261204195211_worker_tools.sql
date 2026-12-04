begin;

create function baas_private.set_worker_availability(available boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed boolean;
begin
  update public.workers w set is_available = available
  where w.user_id = baas_private.current_profile_id() and available is not null
    and baas_private.owns_approved_worker(w.id)
  returning w.is_available into changed;
  if not found then raise exception 'Worker availability unavailable' using errcode = '42501'; end if;
  return changed;
end;
$$;
create function public.set_worker_availability(available boolean) returns boolean
language sql security invoker set search_path = '' as $$
  select baas_private.set_worker_availability(available);
$$;

create function baas_private.worker_earnings(period text, date_from date, date_to date, payment_stage text,
  before_time timestamptz, before_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  worker uuid;
  today date := (now() at time zone 'Asia/Colombo')::date;
  week_start date := date_trunc('week', today::timestamp)::date;
  month_start date := date_trunc('month', today::timestamp)::date;
  step interval;
  chart_start date;
begin
  select w.id into worker from public.workers w where w.user_id = baas_private.current_profile_id()
    and baas_private.owns_approved_worker(w.id);
  if not found then raise exception 'Worker earnings unavailable' using errcode = '42501'; end if;
  if (date_from is not null and not isfinite(date_from)) or (date_to is not null and not isfinite(date_to))
     or date_from > date_to or (before_time is null) <> (before_id is null)
     or (payment_stage is not null and payment_stage not in ('deposit', 'balance')) then
    raise exception 'Invalid earnings filters' using errcode = '22023';
  end if;
  case period
    when 'daily' then step := interval '1 day'; chart_start := today - 6;
    when 'weekly' then step := interval '1 week'; chart_start := week_start - 49;
    when 'monthly' then step := interval '1 month'; chart_start := (month_start - interval '5 months')::date;
    else raise exception 'Invalid chart period' using errcode = '22023';
  end case;

  return (
    with worker_jobs as (
      select j.id, j.customer_id, j.title, j.status from public.jobs j
      where j.is_direct_request and j.worker_id = worker
    ), payments as (
      select p.*, (p.created_at at time zone 'Asia/Colombo')::date as local_date
      from public.simulated_payment_transactions p join worker_jobs j on j.id = p.job_id
      where p.is_simulated
    ), totals as (
      select coalesce(sum(amount_minor_units) filter (where local_date = today),0) as today,
        coalesce(sum(amount_minor_units) filter (where local_date between week_start and today),0) as week,
        coalesce(sum(amount_minor_units) filter (where local_date between month_start and today),0) as month,
        coalesce(sum(amount_minor_units),0) as lifetime
      from payments where outcome = 'succeeded'
    ), history as (
      select p.id, p.created_at, p.stage, p.amount_minor_units, p.outcome, j.title, c.full_name as customer_name
      from payments p join worker_jobs j on j.id = p.job_id join public.profiles c on c.id = j.customer_id
      where (date_from is null or p.local_date >= date_from) and (date_to is null or p.local_date <= date_to)
        and (payment_stage is null or p.stage = payment_stage)
        and (before_time is null or (p.created_at, p.id) < (before_time,before_id))
      order by p.created_at desc,p.id desc limit 21
    ), bars as (
      select bucket::date as day, coalesce(sum(p.amount_minor_units),0) as amount
      from generate_series(chart_start::timestamp, today::timestamp, step) bucket
      left join payments p on p.outcome = 'succeeded' and p.local_date >= bucket::date
        and p.local_date < (bucket + step)::date
      group by bucket
    ), outstanding as (
      select coalesce(sum(greatest(0,(q.total_lkr*100)::bigint - coalesce((
        select sum(p.amount_minor_units) from payments p where p.job_id = j.id and p.quotation_version = q.version
          and p.outcome = 'succeeded'
      ),0))),0) as amount
      from worker_jobs j
      cross join lateral (select b.version,b.total_lkr,b.decision from public.booking_quotations b
        where b.job_id=j.id order by b.version desc limit 1) q
      where q.decision = 'accepted' and j.status in ('awaiting_deposit','confirmed','in_progress',
        'awaiting_customer_confirmation','awaiting_balance','disputed')
    )
    select jsonb_build_object('today',t.today,'week',t.week,'month',t.month,'lifetime',t.lifetime,
      'outstanding',(select amount from outstanding),
      'completed',(select count(*) from worker_jobs where status='completed'),
      'chart',(select coalesce(jsonb_agg(to_jsonb(b) order by b.day),'[]'::jsonb) from bars b),
      'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id desc),'[]'::jsonb) from history h))
    from totals t
  );
end;
$$;

create function public.worker_earnings(period text, date_from date default null, date_to date default null,
  payment_stage text default null, before_time timestamptz default null, before_id uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select baas_private.worker_earnings(period,date_from,date_to,payment_stage,before_time,before_id);
$$;

create table public.booking_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  recipient_role text not null check (recipient_role in ('customer','worker')),
  kind text not null,
  source_id uuid not null,
  job_id uuid references public.jobs(id) on delete cascade,
  job_title text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(recipient_id,recipient_role,kind,source_id)
);
create index booking_notifications_feed_idx on public.booking_notifications (recipient_id,recipient_role,created_at desc,id desc);
create index booking_notifications_job_idx on public.booking_notifications(job_id);
alter table public.booking_notifications enable row level security;
revoke all on public.booking_notifications from public,anon,authenticated;
grant select (id,kind,job_id,job_title,created_at,read_at) on public.booking_notifications to authenticated;
create function baas_private.current_workspace() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select baas_private.current_profile_id()) and role_selected and onboarding_completed;
$$;
revoke execute on function baas_private.current_workspace() from public,anon,authenticated;
grant execute on function baas_private.current_workspace() to authenticated;
create policy booking_notification_owner on public.booking_notifications for select to authenticated
  using (recipient_id = (select baas_private.current_profile_id()) and recipient_role = (select baas_private.current_workspace()));

create function baas_private.mark_booking_notification(notification uuid) returns void
language sql security definer set search_path = '' as $$
  update public.booking_notifications set read_at = now()
  where recipient_id = (select baas_private.current_profile_id()) and recipient_role = (select baas_private.current_workspace())
    and read_at is null and (notification is null or id = notification);
$$;
create function public.mark_booking_notification(notification uuid default null) returns void
language sql security invoker set search_path = '' as $$
  select baas_private.mark_booking_notification(notification);
$$;

create function baas_private.emit_booking_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  worker_profile uuid;
  category text;
  intent text;
  recipient text;
begin
  if tg_table_name = 'workers' then
    if new.user_id is null then return new; end if;
    category := case
      when new.approved_at is not null and new.is_verified and old.approved_at is null then 'verification_approved'
      when new.rejected_at is not null and old.rejected_at is null then 'verification_rejected'
    end;
    if category is not null then
      insert into public.booking_notifications(recipient_id,recipient_role,kind,source_id)
      values(new.user_id,'worker',category,new.id) on conflict do nothing;
    end if;
    return new;
  end if;

  select * into j from public.jobs where id = new.job_id and is_direct_request;
  if not found then return new; end if;
  select user_id into worker_profile from public.workers where id=j.worker_id;
  if tg_table_name = 'simulated_payment_transactions' then
    category := case when new.outcome='failed' then 'payment_failed' else 'payment_succeeded' end;
    insert into public.booking_notifications(recipient_id,recipient_role,kind,source_id,job_id,job_title)
    values(j.customer_id,'customer',category,new.id,j.id,j.title) on conflict do nothing;
    if new.outcome = 'succeeded' then
      category := case when new.stage='deposit' then 'deposit_received' else 'balance_received' end;
      recipient := 'worker';
    end if;
  elsif tg_table_name = 'messages' then
    category := 'message_received';
    if new.sender_role = 'customer' then recipient := 'worker';
    elsif new.sender_role = 'worker' then recipient := 'customer'; end if;
  else
    intent := new.action;
    category := case intent
      when 'request_created' then 'request_received' when 'accept_request' then 'request_accepted'
      when 'reject_request' then 'request_rejected' when 'cancel_request' then 'request_cancelled'
      when 'submit_quotation' then 'quote_received' when 'accept_quotation' then 'quote_accepted'
      when 'decline_quotation' then 'quote_declined' when 'start_work' then 'work_started'
      when 'finish_work' then 'work_finished' when 'confirm_work' then 'work_confirmed'
    end;
    recipient := case new.actor_role when 'worker' then 'customer' when 'customer' then 'worker' end;
  end if;
  if category is not null and recipient is not null and (recipient = 'customer' or worker_profile is not null) then
    insert into public.booking_notifications(recipient_id,recipient_role,kind,source_id,job_id,job_title)
    values(case recipient when 'customer' then j.customer_id else worker_profile end,recipient,category,new.id,j.id,j.title)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger notify_booking_event after insert on public.booking_events
for each row execute function baas_private.emit_booking_notification();
create trigger notify_booking_message after insert on public.messages
for each row execute function baas_private.emit_booking_notification();
create trigger notify_booking_payment after insert on public.simulated_payment_transactions
for each row execute function baas_private.emit_booking_notification();
create trigger notify_worker_verification after update of is_verified,approved_at,rejected_at on public.workers
for each row execute function baas_private.emit_booking_notification();

create function baas_private.booking_ai_context(booking uuid, mode text, message_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := baas_private.current_profile_id();
  workspace text := baas_private.current_workspace();
  j public.jobs;
  result jsonb;
begin
  select * into j from public.jobs where id=booking and is_direct_request;
  if not found or actor is null or not coalesce(
    (workspace='customer' and j.customer_id=actor and mode='translate')
    or (workspace='worker' and baas_private.owns_approved_worker(j.worker_id)), false
  ) then
    raise exception 'Booking AI unavailable' using errcode='42501';
  end if;
  if mode='translate' then
    select jsonb_build_object('actor',actor,'text',m.body) into result from public.messages m
    where m.id=message_id and m.job_id=booking and nullif(trim(m.body),'') is not null
      and (m.pre_acceptance_visible or baas_private.can_read_job(booking,true));
    if not found then raise exception 'Message unavailable' using errcode='42501'; end if;
    return result;
  end if;
  if j.worker_accepted_at is null or j.status in ('cancelled','rejected','completed','disputed')
    or (mode = 'quote' and j.status not in ('discussing','awaiting_deposit')) or mode not in ('quote','reply') then
    raise exception 'AI unavailable at this booking stage' using errcode='55000';
  end if;
  return jsonb_build_object('actor',actor,'issue',left(j.issue_description,900),
    'category',(select c.name from public.service_categories c where c.id=j.category_id),
    'hourly_rate',(select w.hourly_rate_lkr from public.workers w where w.id=j.worker_id),
    'photos',case when mode='quote' then to_jsonb(j.shared_issue_photos[1:2]) else '[]'::jsonb end,
    'messages',coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at,m.id)
      from (select m.id,m.created_at,m.sender_role,left(m.body,360) as body from public.messages m
        where m.job_id=booking and m.body is not null and (m.pre_acceptance_visible or baas_private.can_read_job(booking,true))
        order by m.created_at desc,m.id desc limit 6) m
    ),'[]'::jsonb),
    'quote',(select jsonb_build_object('total',q.total_lkr,'work',left(q.work_description,600),
      'duration',q.duration_minutes,'schedule',q.proposed_schedule) from public.booking_quotations q
      where q.job_id=booking order by q.version desc limit 1));
end;
$$;
create function public.booking_ai_context(booking uuid,mode text,message_id uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select baas_private.booking_ai_context(booking,mode,message_id);
$$;

-- The Edge Function verifies the Clerk identity and booking access before taking a cache lease.
create table baas_private.booking_ai_cache (
  cache_key text primary key,
  lease uuid not null,
  expires_at timestamptz not null,
  response jsonb
);
create table baas_private.booking_ai_calls (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index booking_ai_calls_actor_time_idx on baas_private.booking_ai_calls(actor,created_at);
create index booking_ai_calls_time_idx on baas_private.booking_ai_calls(created_at);
create index booking_ai_cache_expiry_idx on baas_private.booking_ai_cache(expires_at);
alter table baas_private.booking_ai_cache enable row level security;
alter table baas_private.booking_ai_calls enable row level security;
revoke all on baas_private.booking_ai_cache, baas_private.booking_ai_calls from public,anon,authenticated;

create function public.reserve_booking_ai(cache_key text, actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  row baas_private.booking_ai_cache;
  new_lease uuid := gen_random_uuid();
begin
  if cache_key is null or cache_key !~ '^[a-f0-9]{64}$' or actor is null then
    raise exception 'Invalid AI request' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(641804,1);
  delete from baas_private.booking_ai_cache where expires_at <= now();
  delete from baas_private.booking_ai_calls where created_at <= now()-interval '24 hours';
  select * into row from baas_private.booking_ai_cache c where c.cache_key=reserve_booking_ai.cache_key;
  if found then
    if row.response is null then return jsonb_build_object('status','busy'); end if;
    return jsonb_build_object('status','cached','response',row.response);
  end if;
  if (select count(*) from baas_private.booking_ai_calls) >= 300
     or (select count(*) from baas_private.booking_ai_calls c where c.actor=reserve_booking_ai.actor) >= 30
     or (select count(*) from baas_private.booking_ai_calls c where c.actor=reserve_booking_ai.actor
          and c.created_at>now()-interval '1 minute') >= 3 then
    return jsonb_build_object('status','quota');
  end if;
  insert into baas_private.booking_ai_calls(actor) values (actor);
  insert into baas_private.booking_ai_cache values(cache_key,new_lease,now()+interval '40 seconds',null);
  return jsonb_build_object('status','ready','lease',new_lease);
end;
$$;
create function public.finish_booking_ai(cache_key text, lease uuid, result jsonb) returns void
language sql security definer set search_path = '' as $$
  update baas_private.booking_ai_cache c set response=result,
    expires_at=now()+case when result is null then interval '10 seconds' else interval '24 hours' end
  where c.cache_key=finish_booking_ai.cache_key and c.lease=finish_booking_ai.lease;
$$;

revoke execute on function baas_private.emit_booking_notification() from public,anon,authenticated;
revoke execute on function public.reserve_booking_ai(text,uuid), public.finish_booking_ai(text,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.reserve_booking_ai(text,uuid), public.finish_booking_ai(text,uuid,jsonb) to service_role;
revoke execute on function public.set_worker_availability(boolean),baas_private.set_worker_availability(boolean),
  public.worker_earnings(text,date,date,text,timestamptz,uuid),baas_private.worker_earnings(text,date,date,text,timestamptz,uuid),
  public.mark_booking_notification(uuid),baas_private.mark_booking_notification(uuid),
  public.booking_ai_context(uuid,text,uuid),baas_private.booking_ai_context(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.set_worker_availability(boolean),baas_private.set_worker_availability(boolean),
  public.worker_earnings(text,date,date,text,timestamptz,uuid),baas_private.worker_earnings(text,date,date,text,timestamptz,uuid),
  public.mark_booking_notification(uuid),baas_private.mark_booking_notification(uuid),
  public.booking_ai_context(uuid,text,uuid),baas_private.booking_ai_context(uuid,text,uuid) to authenticated;

notify pgrst,'reload schema';
commit;
