begin;

-- Upgraded & new trusted service_role-only RPCs for the Baas Admin Workstation.
-- Explicitly revoked from public, anon, and authenticated so mobile clients cannot call them.

grant select on public.simulated_payment_transactions to service_role;

create or replace function public.admin_dashboard_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pending_workers', (
      select count(*) from public.workers w
      where not w.is_verified and w.approved_at is null and w.rejected_at is null
    ),
    'approved_workers', (
      select count(*) from public.workers w
      where w.is_verified and w.approved_at is not null
    ),
    'rejected_workers', (
      select count(*) from public.workers w
      where w.rejected_at is not null
    ),
    'total_customers', (
      select count(*) from public.profiles p where p.role = 'customer'
    ),
    'total_workers_profiles', (
      select count(*) from public.profiles p where p.role = 'worker'
    ),
    'total_admins', (
      select count(*) from public.profiles p where p.role = 'admin'
    ),
    'total_bookings', (
      select count(*) from public.jobs
    ),
    'active_bookings', (
      select count(*) from public.jobs j
      where j.status not in ('completed', 'cancelled', 'rejected')
    ),
    'completed_bookings', (
      select count(*) from public.jobs j where j.status = 'completed'
    ),
    'disputed_bookings', (
      select count(*) from public.jobs j where j.status = 'disputed'
    ),
    'total_chats', (
      select count(distinct j.id)
      from public.jobs j
      where j.is_direct_request
         or exists (select 1 from public.messages m where m.job_id = j.id)
    ),
    'total_messages', (
      select count(*) from public.messages
    ),
    'total_reviews', (
      select count(*) from public.reviews
    ),
    'total_revenue_lkr', (
      select coalesce(
        (select round(sum(spt.amount_minor_units) / 100.0, 2)
         from public.simulated_payment_transactions spt
         where spt.outcome = 'succeeded'),
        0
      )
    )
  );
$$;

create or replace function public.admin_list_bookings(status_filter text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by updated_at desc, created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', j.id,
      'title', j.title,
      'description', j.description,
      'issue_description', j.issue_description,
      'status', j.status,
      'booking_type', j.booking_type,
      'is_direct_request', j.is_direct_request,
      'area', j.area,
      'address', j.address,
      'hourly_rate_lkr', j.hourly_rate_lkr,
      'total_amount_lkr', j.total_amount_lkr,
      'payment_method', j.payment_method,
      'payment_status', j.payment_status,
      'scheduled_for', j.scheduled_for,
      'worker_accepted_at', j.worker_accepted_at,
      'rejection_reason', j.rejection_reason,
      'created_at', j.created_at,
      'updated_at', j.updated_at,
      'customer_id', j.customer_id,
      'customer_name', cp.full_name,
      'customer_email', cp.email,
      'customer_phone', cp.phone,
      'customer_avatar_url', cp.avatar_url,
      'worker_id', j.worker_id,
      'worker_user_id', w.user_id,
      'worker_name', coalesce(w.full_name, j.request_worker_name),
      'worker_email', wp.email,
      'worker_phone', coalesce(wp.phone, w.phone),
      'worker_avatar_url', coalesce(w.avatar_url, wp.avatar_url),
      'worker_is_verified', w.is_verified,
      'category_name', sc.name,
      'latest_quote_lkr', q.total_lkr,
      'latest_quote_decision', q.decision,
      'message_count', (select count(*) from public.messages m where m.job_id = j.id),
      'last_message_at', (select max(m.created_at) from public.messages m where m.job_id = j.id)
    ) as row_data,
    j.created_at,
    j.updated_at
    from public.jobs j
    left join public.profiles cp on cp.id = j.customer_id
    left join public.workers w on w.id = j.worker_id
    left join public.profiles wp on wp.id = w.user_id
    left join public.service_categories sc on sc.id = j.category_id
    left join lateral (
      select bq.total_lkr, bq.decision
      from public.booking_quotations bq
      where bq.job_id = j.id
      order by bq.version desc
      limit 1
    ) q on true
    where status_filter is null or status_filter = 'all' or j.status = status_filter
    order by j.updated_at desc, j.created_at desc
    limit 250
  ) sub;
$$;

create or replace function public.admin_list_users()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'phone', p.phone,
      'home_address', p.home_address,
      'avatar_url', p.avatar_url,
      'role', p.role,
      'role_selected', p.role_selected,
      'onboarding_completed', p.onboarding_completed,
      'created_at', p.created_at,
      'updated_at', p.updated_at,
      'worker_id', w.id,
      'worker_verified', w.is_verified,
      'worker_available', w.is_available,
      'worker_rating', w.rating,
      'worker_category_name', sc.name,
      'jobs_as_customer', (select count(*) from public.jobs j where j.customer_id = p.id),
      'jobs_as_worker', case
        when w.id is not null then (select count(*) from public.jobs j where j.worker_id = w.id)
        else 0
      end
    ) as row_data,
    p.created_at
    from public.profiles p
    left join lateral (
      select wk.*
      from public.workers wk
      where wk.user_id = p.id
      order by (wk.is_verified and wk.approved_at is not null) desc, wk.created_at desc
      limit 1
    ) w on true
    left join public.service_categories sc on sc.id = w.category_id
    order by p.created_at desc
    limit 300
  ) sub;
$$;

create or replace function public.admin_list_chats(status_filter text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by sort_ts desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'job_id', j.id,
      'title', j.title,
      'issue_description', j.issue_description,
      'status', j.status,
      'booking_type', j.booking_type,
      'is_direct_request', j.is_direct_request,
      'area', j.area,
      'address', j.address,
      'hourly_rate_lkr', j.hourly_rate_lkr,
      'total_amount_lkr', j.total_amount_lkr,
      'payment_status', j.payment_status,
      'scheduled_for', j.scheduled_for,
      'created_at', j.created_at,
      'updated_at', j.updated_at,
      'category_name', sc.name,
      'customer_id', j.customer_id,
      'customer_name', cp.full_name,
      'customer_email', cp.email,
      'customer_phone', cp.phone,
      'customer_avatar_url', cp.avatar_url,
      'customer_home_address', cp.home_address,
      'worker_id', j.worker_id,
      'worker_user_id', w.user_id,
      'worker_name', coalesce(w.full_name, j.request_worker_name),
      'worker_email', wp.email,
      'worker_phone', coalesce(wp.phone, w.phone),
      'worker_avatar_url', coalesce(w.avatar_url, wp.avatar_url),
      'worker_is_verified', w.is_verified,
      'worker_rating', w.rating,
      'worker_hourly_rate_lkr', w.hourly_rate_lkr,
      'message_count', coalesce(ms.msg_count, 0),
      'unread_count', coalesce(ms.unread_count, 0),
      'last_message_body', ms.last_body,
      'last_message_type', ms.last_type,
      'last_message_role', ms.last_role,
      'last_message_at', ms.last_at,
      'latest_quote_lkr', q.total_lkr,
      'latest_quote_version', q.version,
      'latest_quote_decision', q.decision
    ) as row_data,
    coalesce(ms.last_at, j.updated_at, j.created_at) as sort_ts
    from public.jobs j
    left join public.profiles cp on cp.id = j.customer_id
    left join public.workers w on w.id = j.worker_id
    left join public.profiles wp on wp.id = w.user_id
    left join public.service_categories sc on sc.id = j.category_id
    left join lateral (
      select
        count(*)::integer as msg_count,
        count(*) filter (where m.read_at is null and m.sender_role <> 'system')::integer as unread_count,
        (array_agg(m.body order by m.created_at desc, m.id desc))[1] as last_body,
        (array_agg(m.message_type order by m.created_at desc, m.id desc))[1] as last_type,
        (array_agg(m.sender_role order by m.created_at desc, m.id desc))[1] as last_role,
        max(m.created_at) as last_at
      from public.messages m
      where m.job_id = j.id
    ) ms on true
    left join lateral (
      select bq.version, bq.total_lkr, bq.decision
      from public.booking_quotations bq
      where bq.job_id = j.id
      order by bq.version desc
      limit 1
    ) q on true
    where (j.is_direct_request or coalesce(ms.msg_count, 0) > 0)
      and (status_filter is null or status_filter = 'all' or j.status = status_filter)
    order by coalesce(ms.last_at, j.updated_at, j.created_at) desc
    limit 200
  ) sub;
$$;

create or replace function public.admin_get_chat_thread(target_job uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'job', (
      select jsonb_build_object(
        'id', j.id,
        'title', j.title,
        'description', j.description,
        'issue_description', j.issue_description,
        'status', j.status,
        'booking_type', j.booking_type,
        'is_direct_request', j.is_direct_request,
        'area', j.area,
        'address', j.address,
        'hourly_rate_lkr', j.hourly_rate_lkr,
        'total_amount_lkr', j.total_amount_lkr,
        'payment_method', j.payment_method,
        'payment_status', j.payment_status,
        'scheduled_for', j.scheduled_for,
        'worker_accepted_at', j.worker_accepted_at,
        'rejection_reason', j.rejection_reason,
        'shared_issue_photos', j.shared_issue_photos,
        'photo_urls', j.photo_urls,
        'created_at', j.created_at,
        'updated_at', j.updated_at,
        'category_name', sc.name
      )
      from public.jobs j
      left join public.service_categories sc on sc.id = j.category_id
      where j.id = target_job
    ),
    'customer', (
      select jsonb_build_object(
        'id', cp.id,
        'full_name', cp.full_name,
        'email', cp.email,
        'phone', cp.phone,
        'home_address', cp.home_address,
        'avatar_url', cp.avatar_url,
        'created_at', cp.created_at
      )
      from public.jobs j
      join public.profiles cp on cp.id = j.customer_id
      where j.id = target_job
    ),
    'worker', (
      select jsonb_build_object(
        'id', w.id,
        'user_id', w.user_id,
        'full_name', coalesce(w.full_name, j.request_worker_name),
        'email', wp.email,
        'phone', coalesce(wp.phone, w.phone),
        'avatar_url', coalesce(w.avatar_url, wp.avatar_url),
        'location_area', w.location_area,
        'hourly_rate_lkr', w.hourly_rate_lkr,
        'rating', w.rating,
        'completed_jobs', w.completed_jobs,
        'is_verified', w.is_verified,
        'is_available', w.is_available,
        'category_name', sc.name
      )
      from public.jobs j
      left join public.workers w on w.id = j.worker_id
      left join public.profiles wp on wp.id = w.user_id
      left join public.service_categories sc on sc.id = w.category_id
      where j.id = target_job
    ),
    'messages', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'job_id', m.job_id,
          'sender_id', m.sender_id,
          'sender_role', m.sender_role,
          'sender_name', sp.full_name,
          'sender_email', sp.email,
          'sender_avatar_url', sp.avatar_url,
          'message_type', m.message_type,
          'body', m.body,
          'media_url', m.media_url,
          'read_at', m.read_at,
          'created_at', m.created_at
        )
        order by m.created_at asc, m.id asc
      )
      from public.messages m
      left join public.profiles sp on sp.id = m.sender_id
      where m.job_id = target_job
    ), '[]'::jsonb),
    'quotations', coalesce((
      select jsonb_agg(to_jsonb(q) order by q.version desc)
      from public.booking_quotations q
      where q.job_id = target_job
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'actor_id', e.actor_id,
          'actor_role', e.actor_role,
          'actor_name', ap.full_name,
          'actor_email', ap.email,
          'action', e.action,
          'previous_status', e.previous_status,
          'status', e.status,
          'quotation_id', e.quotation_id,
          'created_at', e.created_at
        )
        order by e.created_at desc, e.id desc
      )
      from public.booking_events e
      left join public.profiles ap on ap.id = e.actor_id
      where e.job_id = target_job
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(spt) order by spt.created_at desc)
      from public.simulated_payment_transactions spt
      where spt.job_id = target_job
    ), '[]'::jsonb),
    'review', (
      select to_jsonb(r)
      from public.reviews r
      where r.job_id = target_job
      limit 1
    )
  );
$$;

create or replace function public.admin_send_system_message(target_job uuid, message_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_body text := nullif(trim(coalesce(message_body, '')), '');
  actor_profile uuid;
  new_id uuid;
begin
  if clean_body is null or char_length(clean_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters' using errcode = '22023';
  end if;

  select coalesce(
    (select p.id from public.profiles p where p.role = 'admin' order by p.created_at asc limit 1),
    j.customer_id
  )
  into actor_profile
  from public.jobs j
  where j.id = target_job;

  if actor_profile is null then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;

  insert into public.messages (job_id, sender_id, sender_role, message_type, body, pre_acceptance_visible)
  values (target_job, actor_profile, 'system', 'status_update', '[Admin Notice] ' || clean_body, true)
  returning id into new_id;

  update public.jobs set updated_at = now() where id = target_job;
  return new_id;
end;
$$;

create or replace function public.admin_list_payments()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', spt.id,
      'job_id', spt.job_id,
      'job_title', j.title,
      'job_status', j.status,
      'quotation_version', spt.quotation_version,
      'stage', spt.stage,
      'amount_minor_units', spt.amount_minor_units,
      'outcome', spt.outcome,
      'is_simulated', spt.is_simulated,
      'created_at', spt.created_at,
      'customer_id', j.customer_id,
      'customer_name', cp.full_name,
      'customer_email', cp.email,
      'worker_id', j.worker_id,
      'worker_user_id', w.user_id,
      'worker_name', coalesce(w.full_name, j.request_worker_name),
      'worker_email', wp.email
    ) as row_data,
    spt.created_at
    from public.simulated_payment_transactions spt
    join public.jobs j on j.id = spt.job_id
    left join public.profiles cp on cp.id = j.customer_id
    left join public.workers w on w.id = j.worker_id
    left join public.profiles wp on wp.id = w.user_id
    order by spt.created_at desc
    limit 200
  ) sub;
$$;

revoke execute on function
  public.admin_dashboard_overview(),
  public.admin_list_bookings(text),
  public.admin_list_users(),
  public.admin_list_chats(text),
  public.admin_get_chat_thread(uuid),
  public.admin_send_system_message(uuid, text),
  public.admin_list_payments()
from public, anon, authenticated;

grant execute on function
  public.admin_dashboard_overview(),
  public.admin_list_bookings(text),
  public.admin_list_users(),
  public.admin_list_chats(text),
  public.admin_get_chat_thread(uuid),
  public.admin_send_system_message(uuid, text),
  public.admin_list_payments()
to service_role;

notify pgrst, 'reload schema';

commit;
