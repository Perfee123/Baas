begin;

-- ============================================================================
-- Full Backend Sync Migration
-- Syncs Public Gigs, Gig Offers, Gig Photos, User Preferences (addresses, cards,
-- recent contacts, recent searches, saved promo, language, notifications),
-- Promotions catalog, Message read receipts, and Editable Reviews.
-- ============================================================================

-- 1. Public-readable storage bucket for customer gig photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gig-photos',
  'gig-photos',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set public = true;

drop policy if exists "Anyone can view gig photos" on storage.objects;
create policy "Anyone can view gig photos"
  on storage.objects for select to public
  using (bucket_id = 'gig-photos');

drop policy if exists "Users can upload own gig photos" on storage.objects;
create policy "Users can upload own gig photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gig-photos'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Users can update own gig photos" on storage.objects;
create policy "Users can update own gig photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'gig-photos'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  )
  with check (
    bucket_id = 'gig-photos'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

drop policy if exists "Users can delete own gig photos" on storage.objects;
create policy "Users can delete own gig photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'gig-photos'
    and (storage.foldername(name))[1] = (select baas_private.current_profile_id())::text
  );

-- 2. Extend public.jobs for public gig fields without colliding with direct-booking upfront_requested_lkr
alter table public.jobs
  add column if not exists budget_max_lkr numeric(10, 2) check (budget_max_lkr is null or budget_max_lkr >= 0),
  add column if not exists priority_boost_lkr numeric(10, 2) not null default 0 check (priority_boost_lkr >= 0),
  add column if not exists scheduled_date_label text,
  add column if not exists scheduled_time_label text;

create index if not exists idx_jobs_public_gigs_open
  on public.jobs (booking_type, status, priority_boost_lkr desc, created_at desc)
  where booking_type = 'public_post';

-- 3. Gig Offers table
create table if not exists public.gig_offers (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  worker_id uuid not null references public.workers(id) on delete cascade,
  worker_name text not null,
  worker_avatar text,
  worker_rating numeric(3, 2) not null default 5.00,
  worker_category text not null default 'Specialist',
  quoted_lkr numeric(10, 2) not null check (quoted_lkr >= 500 and quoted_lkr <= 99999999.99),
  eta_label text not null,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, worker_id)
);

create index if not exists idx_gig_offers_job_created
  on public.gig_offers (job_id, created_at desc);

create index if not exists idx_gig_offers_worker_created
  on public.gig_offers (worker_id, created_at desc);

drop trigger if exists gig_offers_set_updated_at on public.gig_offers;
create trigger gig_offers_set_updated_at
  before update on public.gig_offers
  for each row execute function public.set_updated_at();

alter table public.gig_offers enable row level security;
revoke all on public.gig_offers from public, anon, authenticated;
grant select on public.gig_offers to authenticated;
grant select, insert, update, delete on public.gig_offers to service_role;

drop policy if exists gig_offers_participant_select on public.gig_offers;
create policy gig_offers_participant_select
  on public.gig_offers for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = gig_offers.job_id
        and j.customer_id = (select baas_private.current_profile_id())
    )
    or exists (
      select 1 from public.workers w
      where w.id = gig_offers.worker_id
        and w.user_id = (select baas_private.current_profile_id())
    )
  );

-- Emit notifications for gig offers
create or replace function baas_private.emit_gig_offer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.jobs;
  worker_profile uuid;
begin
  select * into j from public.jobs where id = new.job_id;
  if not found then
    return new;
  end if;

  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.status = 'pending' and (old.quoted_lkr is distinct from new.quoted_lkr or old.eta_label is distinct from new.eta_label or old.note is distinct from new.note)) then
    insert into public.booking_notifications (recipient_id, recipient_role, kind, source_id, job_id, job_title)
    values (j.customer_id, 'customer', 'offer_received', new.id, j.id, j.title)
    on conflict (recipient_id, recipient_role, kind, source_id) do update
      set created_at = now(), read_at = null, job_title = excluded.job_title;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted', 'declined') then
    select w.user_id into worker_profile from public.workers w where w.id = new.worker_id;
    if worker_profile is not null then
      insert into public.booking_notifications (recipient_id, recipient_role, kind, source_id, job_id, job_title)
      values (
        worker_profile,
        'worker',
        case when new.status = 'accepted' then 'offer_accepted' else 'offer_declined' end,
        new.id,
        j.id,
        j.title
      )
      on conflict (recipient_id, recipient_role, kind, source_id) do update
        set created_at = now(), read_at = null, job_title = excluded.job_title;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function baas_private.emit_gig_offer_notification() from public, anon, authenticated;

drop trigger if exists notify_gig_offer_events on public.gig_offers;
create trigger notify_gig_offer_events
  after insert or update on public.gig_offers
  for each row execute function baas_private.emit_gig_offer_notification();

-- Helper: check if caller is an approved worker
create or replace function baas_private.is_approved_worker()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workers w
    join public.profiles p on p.id = w.user_id
    where p.id = (select baas_private.current_profile_id())
      and p.role = 'worker'
      and p.role_selected
      and p.onboarding_completed
      and w.is_verified
      and w.approved_at is not null
  );
$$;

revoke execute on function baas_private.is_approved_worker() from public, anon, authenticated;
grant execute on function baas_private.is_approved_worker() to authenticated;

-- 4. Public Gig RPCs
create or replace function baas_private.list_public_gigs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  approved_worker boolean := baas_private.is_approved_worker();
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(row_data order by priority_boost desc, created_at desc)
    from (
      select
        j.id,
        greatest(j.priority_boost_lkr, j.upfront_requested_lkr) as priority_boost,
        j.created_at,
        jsonb_build_object(
          'id', j.id,
          'customer_id', j.customer_id,
          'worker_id', j.worker_id,
          'category_id', j.category_id,
          'title', j.title,
          'description', j.description,
          'issue_description', coalesce(
            nullif(j.issue_description, ''),
            concat_ws(' · ', nullif(j.scheduled_date_label, ''), nullif(j.scheduled_time_label, ''))
          ),
          'area', coalesce(
            nullif(j.area, ''),
            nullif(trim(split_part(j.address, ',', array_length(string_to_array(j.address, ','), 1))), ''),
            j.address
          ),
          'address', j.address,
          'hourly_rate_lkr', j.hourly_rate_lkr,
          'total_amount_lkr', j.total_amount_lkr,
          'budget_max_lkr', coalesce(j.budget_max_lkr, j.total_amount_lkr),
          'upfront_requested_lkr', greatest(j.priority_boost_lkr, j.upfront_requested_lkr),
          'priority_boost_lkr', greatest(j.priority_boost_lkr, j.upfront_requested_lkr),
          'status', j.status,
          'payment_status', j.payment_status,
          'payment_method', j.payment_method,
          'photo_urls', coalesce(j.photo_urls, '{}'::text[]),
          'contact_preference', j.contact_preference,
          'scheduled_date_label', j.scheduled_date_label,
          'scheduled_time_label', j.scheduled_time_label,
          'customer_name', coalesce(nullif(trim(cp.full_name), ''), 'Baas Customer'),
          'customer_verified', coalesce(cp.onboarding_completed, false),
          'customer_completed_jobs', (
            select count(*)::integer from public.jobs cj
            where cj.customer_id = j.customer_id and cj.status = 'completed'
          ),
          'customer_phone', case
            when j.customer_id = actor then cp.phone
            when approved_worker and j.contact_preference in ('phone', 'whatsapp') then cp.phone
            else null
          end,
          'responses_count', (
            select count(*)::integer from public.gig_offers go
            where go.job_id = j.id and go.status <> 'declined'
          ),
          'created_at', j.created_at,
          'updated_at', j.updated_at
        ) as row_data
      from public.jobs j
      left join public.profiles cp on cp.id = j.customer_id
      where j.booking_type = 'public_post'
        and not j.is_direct_request
        and (
          (j.customer_id = actor and j.status in ('open', 'pending_approval', 'accepted'))
          or (approved_worker and j.status = 'open')
        )
      order by greatest(j.priority_boost_lkr, j.upfront_requested_lkr) desc, j.created_at desc
      limit 150
    ) sub
  ), '[]'::jsonb);
end;
$$;

create or replace function public.list_public_gigs()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select baas_private.list_public_gigs();
$$;

create or replace function baas_private.create_public_gig(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_address text,
  p_budget_lkr numeric,
  p_priority_boost_lkr numeric default 0,
  p_scheduled_date_label text default 'Flexible',
  p_scheduled_time_label text default 'In-App Chat',
  p_payment_status text default 'unpaid',
  p_payment_method text default null,
  p_photo_urls text[] default '{}',
  p_budget_max_lkr numeric default null,
  p_contact_preference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  cat_row public.service_categories%rowtype;
  clean_title text := trim(coalesce(p_title, ''));
  clean_desc text := trim(coalesce(p_description, ''));
  clean_addr text := trim(coalesce(p_address, ''));
  clean_date text := coalesce(nullif(trim(coalesce(p_scheduled_date_label, '')), ''), 'Flexible');
  clean_time text := coalesce(nullif(trim(coalesce(p_scheduled_time_label, '')), ''), 'In-App Chat');
  clean_boost numeric := greatest(0, coalesce(p_priority_boost_lkr, 0));
  clean_pay_status text := case
    when p_payment_status in ('unpaid', 'upfront_paid', 'paid', 'cash_deposited') then p_payment_status
    else 'unpaid'
  end;
  clean_pay_method text := case
    when p_payment_method in ('stripe', 'cash') then p_payment_method
    else null
  end;
  clean_contact text := case
    when lower(coalesce(p_contact_preference, '')) in ('in_app', 'phone', 'whatsapp')
      then lower(p_contact_preference)
    when lower(clean_time) like '%whatsapp%' then 'whatsapp'
    when lower(clean_time) like '%phone%' or lower(clean_time) like '%call%' then 'phone'
    else 'in_app'
  end;
  short_area text;
  addr_parts text[];
  new_id uuid;
begin
  if actor is null or not exists (
    select 1 from public.profiles p
    where p.id = actor and p.role = 'customer' and p.role_selected and p.onboarding_completed
  ) then
    raise exception 'A linked customer profile is required' using errcode = '42501';
  end if;

  if char_length(clean_title) not between 3 and 200
     or char_length(clean_desc) not between 5 and 4000
     or char_length(clean_addr) not between 5 and 500
     or p_budget_lkr is null or p_budget_lkr < 500 or p_budget_lkr > 99999999.99 then
    raise exception 'Invalid gig details' using errcode = '22023';
  end if;

  select * into cat_row from public.service_categories c
  where c.id = p_category_id and c.is_active;
  if not found then
    raise exception 'Invalid service category' using errcode = '22023';
  end if;

  addr_parts := string_to_array(clean_addr, ',');
  short_area := coalesce(nullif(trim(addr_parts[array_length(addr_parts, 1)]), ''), clean_addr);

  insert into public.jobs (
    customer_id,
    worker_id,
    category_id,
    booking_type,
    is_direct_request,
    title,
    description,
    issue_description,
    address,
    area,
    status,
    hourly_rate_lkr,
    total_amount_lkr,
    budget_max_lkr,
    upfront_requested_lkr,
    priority_boost_lkr,
    scheduled_date_label,
    scheduled_time_label,
    payment_status,
    payment_method,
    photo_urls,
    contact_preference
  )
  values (
    actor,
    null,
    cat_row.id,
    'public_post',
    false,
    clean_title,
    clean_desc,
    left(clean_date || ' · ' || clean_time, 500),
    clean_addr,
    left(short_area, 120),
    'open',
    cat_row.base_hourly_rate_lkr,
    round(p_budget_lkr, 2),
    case when p_budget_max_lkr is not null and p_budget_max_lkr >= p_budget_lkr then round(p_budget_max_lkr, 2) else round(p_budget_lkr, 2) end,
    clean_boost,
    clean_boost,
    clean_date,
    clean_time,
    clean_pay_status,
    clean_pay_method,
    coalesce(p_photo_urls, '{}'::text[]),
    clean_contact
  )
  returning id into new_id;

  return new_id;
end;
$$;

create or replace function public.create_public_gig(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_address text,
  p_budget_lkr numeric,
  p_priority_boost_lkr numeric default 0,
  p_scheduled_date_label text default 'Flexible',
  p_scheduled_time_label text default 'In-App Chat',
  p_payment_status text default 'unpaid',
  p_payment_method text default null,
  p_photo_urls text[] default '{}',
  p_budget_max_lkr numeric default null,
  p_contact_preference text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select baas_private.create_public_gig(
    p_category_id, p_title, p_description, p_address, p_budget_lkr, p_priority_boost_lkr,
    p_scheduled_date_label, p_scheduled_time_label, p_payment_status, p_payment_method,
    p_photo_urls, p_budget_max_lkr, p_contact_preference
  );
$$;

create or replace function baas_private.update_public_gig(
  p_job_id uuid,
  p_category_id uuid,
  p_title text,
  p_description text,
  p_address text,
  p_budget_lkr numeric,
  p_scheduled_date_label text default 'Flexible',
  p_scheduled_time_label text default 'In-App Chat',
  p_photo_urls text[] default null,
  p_budget_max_lkr numeric default null,
  p_contact_preference text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  cat_row public.service_categories%rowtype;
  clean_title text := trim(coalesce(p_title, ''));
  clean_desc text := trim(coalesce(p_description, ''));
  clean_addr text := trim(coalesce(p_address, ''));
  clean_date text := coalesce(nullif(trim(coalesce(p_scheduled_date_label, '')), ''), 'Flexible');
  clean_time text := coalesce(nullif(trim(coalesce(p_scheduled_time_label, '')), ''), 'In-App Chat');
  clean_contact text := case
    when lower(coalesce(p_contact_preference, '')) in ('in_app', 'phone', 'whatsapp')
      then lower(p_contact_preference)
    when lower(clean_time) like '%whatsapp%' then 'whatsapp'
    when lower(clean_time) like '%phone%' or lower(clean_time) like '%call%' then 'phone'
    else 'in_app'
  end;
  short_area text;
  addr_parts text[];
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if char_length(clean_title) not between 3 and 200
     or char_length(clean_desc) not between 5 and 4000
     or char_length(clean_addr) not between 5 and 500
     or p_budget_lkr is null or p_budget_lkr < 500 or p_budget_lkr > 99999999.99 then
    raise exception 'Invalid gig details' using errcode = '22023';
  end if;

  select * into cat_row from public.service_categories c
  where c.id = p_category_id and c.is_active;
  if not found then
    raise exception 'Invalid service category' using errcode = '22023';
  end if;

  addr_parts := string_to_array(clean_addr, ',');
  short_area := coalesce(nullif(trim(addr_parts[array_length(addr_parts, 1)]), ''), clean_addr);

  update public.jobs j
  set
    category_id = cat_row.id,
    hourly_rate_lkr = cat_row.base_hourly_rate_lkr,
    title = clean_title,
    description = clean_desc,
    issue_description = left(clean_date || ' · ' || clean_time, 500),
    address = clean_addr,
    area = left(short_area, 120),
    total_amount_lkr = round(p_budget_lkr, 2),
    budget_max_lkr = case
      when p_budget_max_lkr is not null and p_budget_max_lkr >= p_budget_lkr then round(p_budget_max_lkr, 2)
      else round(p_budget_lkr, 2)
    end,
    scheduled_date_label = clean_date,
    scheduled_time_label = clean_time,
    photo_urls = coalesce(p_photo_urls, j.photo_urls),
    contact_preference = clean_contact,
    updated_at = now()
  where j.id = p_job_id
    and j.customer_id = actor
    and j.booking_type = 'public_post'
    and j.status in ('open', 'pending_approval');

  if not found then
    raise exception 'Gig unavailable for editing' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.update_public_gig(
  p_job_id uuid,
  p_category_id uuid,
  p_title text,
  p_description text,
  p_address text,
  p_budget_lkr numeric,
  p_scheduled_date_label text default 'Flexible',
  p_scheduled_time_label text default 'In-App Chat',
  p_photo_urls text[] default null,
  p_budget_max_lkr numeric default null,
  p_contact_preference text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select baas_private.update_public_gig(
    p_job_id, p_category_id, p_title, p_description, p_address, p_budget_lkr,
    p_scheduled_date_label, p_scheduled_time_label, p_photo_urls, p_budget_max_lkr, p_contact_preference
  );
$$;

create or replace function baas_private.toggle_public_gig(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  next_status text;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  update public.jobs j
  set status = case when j.status = 'open' then 'pending_approval' else 'open' end,
      updated_at = now()
  where j.id = p_job_id
    and j.customer_id = actor
    and j.booking_type = 'public_post'
    and j.status in ('open', 'pending_approval')
  returning j.status into next_status;

  if not found then
    raise exception 'Gig unavailable' using errcode = '42501';
  end if;

  return next_status;
end;
$$;

create or replace function public.toggle_public_gig(p_job_id uuid)
returns text
language sql
security invoker
set search_path = ''
as $$
  select baas_private.toggle_public_gig(p_job_id);
$$;

create or replace function baas_private.delete_public_gig(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  delete from public.jobs j
  where j.id = p_job_id
    and j.customer_id = actor
    and j.booking_type = 'public_post'
    and j.status in ('open', 'pending_approval', 'cancelled');

  if not found then
    raise exception 'Gig cannot be deleted' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.delete_public_gig(p_job_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select baas_private.delete_public_gig(p_job_id);
$$;

create or replace function baas_private.submit_gig_offer(
  p_job_id uuid,
  p_quoted_lkr numeric,
  p_eta_label text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  work_rec record;
  gig_row public.jobs%rowtype;
  offer_row public.gig_offers%rowtype;
  clean_eta text := coalesce(nullif(trim(coalesce(p_eta_label, '')), ''), 'Flexible');
  clean_note text := left(trim(coalesce(p_note, '')), 2000);
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select w.id, w.full_name, coalesce(w.avatar_url, p.avatar_url) as avatar_url,
         w.rating, coalesce(c.name, 'Specialist') as category_name
  into work_rec
  from public.workers w
  join public.profiles p on p.id = w.user_id
  left join public.service_categories c on c.id = w.category_id
  where p.id = actor
    and p.role = 'worker'
    and p.role_selected
    and p.onboarding_completed
    and w.is_verified
    and w.approved_at is not null
  order by w.created_at, w.id
  limit 1;

  if not found then
    raise exception 'Approved worker account required' using errcode = '42501';
  end if;

  if p_quoted_lkr is null or p_quoted_lkr < 500 or p_quoted_lkr > 99999999.99 then
    raise exception 'Offer amount must be at least LKR 500' using errcode = '22023';
  end if;

  select * into gig_row
  from public.jobs j
  where j.id = p_job_id
    and j.booking_type = 'public_post'
    and j.status = 'open'
  for update;

  if not found then
    raise exception 'This gig is no longer accepting offers' using errcode = '55000';
  end if;

  if gig_row.customer_id = actor then
    raise exception 'Cannot submit an offer on your own gig' using errcode = '42501';
  end if;

  insert into public.gig_offers (
    job_id, worker_id, worker_name, worker_avatar, worker_rating, worker_category,
    quoted_lkr, eta_label, note, status
  )
  values (
    p_job_id, work_rec.id, work_rec.full_name, work_rec.avatar_url, work_rec.rating, work_rec.category_name,
    round(p_quoted_lkr, 2), left(clean_eta, 120), clean_note, 'pending'
  )
  on conflict (job_id, worker_id) do update set
    worker_name = excluded.worker_name,
    worker_avatar = excluded.worker_avatar,
    worker_rating = excluded.worker_rating,
    worker_category = excluded.worker_category,
    quoted_lkr = excluded.quoted_lkr,
    eta_label = excluded.eta_label,
    note = excluded.note,
    status = case when public.gig_offers.status = 'accepted' then 'accepted' else 'pending' end,
    updated_at = now()
  returning * into offer_row;

  return to_jsonb(offer_row);
end;
$$;

create or replace function public.submit_gig_offer(
  p_job_id uuid,
  p_quoted_lkr numeric,
  p_eta_label text,
  p_note text default ''
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select baas_private.submit_gig_offer(p_job_id, p_quoted_lkr, p_eta_label, p_note);
$$;

create or replace function baas_private.withdraw_gig_offer(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  delete from public.gig_offers go
  using public.workers w
  where go.job_id = p_job_id
    and go.worker_id = w.id
    and w.user_id = actor
    and go.status = 'pending';
end;
$$;

create or replace function public.withdraw_gig_offer(p_job_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select baas_private.withdraw_gig_offer(p_job_id);
$$;

create or replace function baas_private.respond_gig_offer(
  p_job_id uuid,
  p_worker_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  gig_row public.jobs%rowtype;
  offer_row public.gig_offers%rowtype;
  worker_row public.workers%rowtype;
  short_area text;
  addr_parts text[];
  quote_id uuid;
  msg_text text;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_decision not in ('accepted', 'declined') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;

  select * into gig_row
  from public.jobs j
  where j.id = p_job_id
    and j.customer_id = actor
  for update;

  if not found then
    raise exception 'Gig unavailable' using errcode = '42501';
  end if;

  if p_decision = 'declined' then
    update public.gig_offers
    set status = 'declined', updated_at = now()
    where job_id = p_job_id
      and worker_id = p_worker_id
      and status = 'pending';

    return jsonb_build_object('job_id', p_job_id, 'decision', 'declined');
  end if;

  -- Accepting an offer converts the open gig into a synced direct booking workflow
  if gig_row.booking_type <> 'public_post' or gig_row.status not in ('open', 'pending_approval') then
    raise exception 'This gig already has an assigned professional' using errcode = '55000';
  end if;

  select w.* into worker_row
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where w.id = p_worker_id
    and w.is_verified
    and w.approved_at is not null
    and p.role = 'worker'
    and p.role_selected
    and p.onboarding_completed;

  if not found then
    raise exception 'Selected professional is no longer available' using errcode = '55000';
  end if;

  select * into offer_row
  from public.gig_offers go
  where go.job_id = p_job_id
    and go.worker_id = p_worker_id
    and go.status = 'pending'
  for update;

  if not found then
    raise exception 'Offer is no longer available' using errcode = '55000';
  end if;

  update public.gig_offers
  set status = case when worker_id = p_worker_id then 'accepted' else 'declined' end,
      updated_at = now()
  where job_id = p_job_id
    and status = 'pending';

  addr_parts := string_to_array(gig_row.address, ',');
  short_area := coalesce(
    nullif(trim(gig_row.area), ''),
    nullif(trim(addr_parts[array_length(addr_parts, 1)]), ''),
    gig_row.address
  );

  update public.jobs
  set
    booking_type = 'direct',
    is_direct_request = true,
    worker_id = worker_row.id,
    request_worker_name = worker_row.full_name,
    worker_accepted_at = clock_timestamp(),
    status = 'discussing',
    hourly_rate_lkr = greatest(1, worker_row.hourly_rate_lkr),
    total_amount_lkr = offer_row.quoted_lkr,
    upfront_requested_lkr = 0,
    payment_status = 'unpaid',
    area = left(short_area, 120),
    issue_description = left(gig_row.description, 4000),
    shared_issue_photos = coalesce(gig_row.photo_urls, '{}'::text[]),
    updated_at = now()
  where id = p_job_id;

  insert into public.booking_quotations (
    job_id, version, total_lkr, work_description, duration_minutes, notes
  )
  values (
    p_job_id,
    1,
    offer_row.quoted_lkr,
    left(gig_row.description, 4000),
    60,
    nullif(trim(offer_row.note), '')
  )
  on conflict (job_id, version) do nothing
  returning id into quote_id;

  insert into public.booking_events (
    job_id, actor_id, actor_role, action, previous_status, status, quotation_id
  )
  values (
    p_job_id,
    coalesce(worker_row.user_id, actor),
    'worker',
    'accept_request',
    'open',
    'discussing',
    quote_id
  );

  msg_text := format(
    'Thanks for accepting my offer of LKR %s (%s)! I am ready to confirm the schedule.',
    trim(to_char(offer_row.quoted_lkr, 'FM999,999,990')),
    offer_row.eta_label
  );

  insert into public.messages (
    job_id, sender_id, sender_role, message_type, body, pre_acceptance_visible
  )
  values (
    p_job_id,
    coalesce(worker_row.user_id, actor),
    'worker',
    'text',
    msg_text,
    true
  );

  return jsonb_build_object('job_id', p_job_id, 'decision', 'accepted', 'quotation_id', quote_id);
end;
$$;

create or replace function public.respond_gig_offer(
  p_job_id uuid,
  p_worker_id uuid,
  p_decision text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select baas_private.respond_gig_offer(p_job_id, p_worker_id, p_decision);
$$;

revoke execute on function
  baas_private.list_public_gigs(),
  public.list_public_gigs(),
  baas_private.create_public_gig(uuid, text, text, text, numeric, numeric, text, text, text, text, text[], numeric, text),
  public.create_public_gig(uuid, text, text, text, numeric, numeric, text, text, text, text, text[], numeric, text),
  baas_private.update_public_gig(uuid, uuid, text, text, text, numeric, text, text, text[], numeric, text),
  public.update_public_gig(uuid, uuid, text, text, text, numeric, text, text, text[], numeric, text),
  baas_private.toggle_public_gig(uuid),
  public.toggle_public_gig(uuid),
  baas_private.delete_public_gig(uuid),
  public.delete_public_gig(uuid),
  baas_private.submit_gig_offer(uuid, numeric, text, text),
  public.submit_gig_offer(uuid, numeric, text, text),
  baas_private.withdraw_gig_offer(uuid),
  public.withdraw_gig_offer(uuid),
  baas_private.respond_gig_offer(uuid, uuid, text),
  public.respond_gig_offer(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  baas_private.list_public_gigs(),
  public.list_public_gigs(),
  baas_private.create_public_gig(uuid, text, text, text, numeric, numeric, text, text, text, text, text[], numeric, text),
  public.create_public_gig(uuid, text, text, text, numeric, numeric, text, text, text, text, text[], numeric, text),
  baas_private.update_public_gig(uuid, uuid, text, text, text, numeric, text, text, text[], numeric, text),
  public.update_public_gig(uuid, uuid, text, text, text, numeric, text, text, text[], numeric, text),
  baas_private.toggle_public_gig(uuid),
  public.toggle_public_gig(uuid),
  baas_private.delete_public_gig(uuid),
  public.delete_public_gig(uuid),
  baas_private.submit_gig_offer(uuid, numeric, text, text),
  public.submit_gig_offer(uuid, numeric, text, text),
  baas_private.withdraw_gig_offer(uuid),
  public.withdraw_gig_offer(uuid),
  baas_private.respond_gig_offer(uuid, uuid, text),
  public.respond_gig_offer(uuid, uuid, text)
to authenticated;

-- 5. User Preferences table (synced addresses, non-sensitive card summaries, recent workers, searches, promo, language, notifications)
create table if not exists public.user_preferences (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'si', 'ta')),
  notifications_enabled boolean not null default true,
  saved_addresses jsonb not null default '[]'::jsonb,
  active_address_id text,
  saved_cards jsonb not null default '[]'::jsonb,
  recent_worker_ids uuid[] not null default '{}',
  recent_searches text[] not null default '{}',
  saved_promo_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from public, anon, authenticated;
grant select on public.user_preferences to authenticated;
grant select, insert, update, delete on public.user_preferences to service_role;

drop policy if exists user_preferences_owner_select on public.user_preferences;
create policy user_preferences_owner_select
  on public.user_preferences for select to authenticated
  using (profile_id = (select baas_private.current_profile_id()));

create or replace function baas_private.get_my_preferences()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'profile_id', up.profile_id,
        'preferred_language', up.preferred_language,
        'notifications_enabled', up.notifications_enabled,
        'saved_addresses', up.saved_addresses,
        'active_address_id', up.active_address_id,
        'saved_cards', up.saved_cards,
        'recent_worker_ids', up.recent_worker_ids,
        'recent_searches', up.recent_searches,
        'saved_promo_code', up.saved_promo_code,
        'updated_at', up.updated_at
      )
      from public.user_preferences up
      where up.profile_id = (select baas_private.current_profile_id())
    ),
    jsonb_build_object(
      'profile_id', (select baas_private.current_profile_id()),
      'preferred_language', 'en',
      'notifications_enabled', true,
      'saved_addresses', '[]'::jsonb,
      'active_address_id', null,
      'saved_cards', '[]'::jsonb,
      'recent_worker_ids', '[]'::jsonb,
      'recent_searches', '[]'::jsonb,
      'saved_promo_code', null
    )
  );
$$;

create or replace function baas_private.save_my_preferences(patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  existing public.user_preferences%rowtype;
  next_lang text;
  next_notif boolean;
  next_addresses jsonb;
  next_active_addr text;
  next_cards jsonb;
  next_recent_workers uuid[];
  next_recent_searches text[];
  next_promo text;
  result_row public.user_preferences%rowtype;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if patch is null or jsonb_typeof(patch) <> 'object' then
    raise exception 'Invalid preferences payload' using errcode = '22023';
  end if;

  select * into existing from public.user_preferences where profile_id = actor;

  next_lang := coalesce(
    case
      when patch ? 'preferred_language' and (patch->>'preferred_language') in ('en', 'si', 'ta')
        then patch->>'preferred_language'
      else null
    end,
    existing.preferred_language,
    'en'
  );

  next_notif := case
    when patch ? 'notifications_enabled' and jsonb_typeof(patch->'notifications_enabled') = 'boolean'
      then (patch->>'notifications_enabled')::boolean
    else coalesce(existing.notifications_enabled, true)
  end;

  if patch ? 'saved_addresses' and jsonb_typeof(patch->'saved_addresses') = 'array' then
    next_addresses := coalesce((
      select jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object(
          'id', left(coalesce(nullif(trim(elem->>'id'), ''), 'addr-' || ord::text), 64),
          'label', left(coalesce(nullif(trim(elem->>'label'), ''), 'Home'), 60),
          'line', left(trim(elem->>'line'), 400),
          'latitude', case when jsonb_typeof(elem->'latitude') = 'number' then (elem->'latitude') else null end,
          'longitude', case when jsonb_typeof(elem->'longitude') = 'number' then (elem->'longitude') else null end
        ))
        order by ord
      )
      from jsonb_array_elements(patch->'saved_addresses') with ordinality as t(elem, ord)
      where ord <= 20 and length(trim(coalesce(elem->>'line', ''))) >= 2
    ), '[]'::jsonb);
  else
    next_addresses := coalesce(existing.saved_addresses, '[]'::jsonb);
  end if;

  next_active_addr := case
    when patch ? 'active_address_id' then nullif(left(trim(coalesce(patch->>'active_address_id', '')), 64), '')
    else existing.active_address_id
  end;

  if patch ? 'saved_cards' and jsonb_typeof(patch->'saved_cards') = 'array' then
    -- Strictly allow only non-sensitive card display metadata (never PAN or CVC), max 2 cards
    next_cards := coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', left(coalesce(nullif(trim(elem->>'id'), ''), 'card-' || ord::text), 64),
          'brand', case when elem->>'brand' = 'Mastercard' then 'Mastercard' else 'Visa' end,
          'last4', right(regexp_replace(coalesce(elem->>'last4', '0000'), '\D', '', 'g'), 4),
          'nickname', left(coalesce(nullif(trim(elem->>'nickname'), ''), 'Personal'), 40),
          'exp', left(trim(coalesce(elem->>'exp', '12/29')), 7),
          'isDefault', coalesce((elem->>'isDefault')::boolean, false)
        )
        order by ord
      )
      from jsonb_array_elements(patch->'saved_cards') with ordinality as t(elem, ord)
      where ord <= 2
    ), '[]'::jsonb);
  else
    next_cards := coalesce(existing.saved_cards, '[]'::jsonb);
  end if;

  if patch ? 'recent_worker_ids' and jsonb_typeof(patch->'recent_worker_ids') = 'array' then
    next_recent_workers := coalesce((
      select array_agg((elem #>> '{}')::uuid order by ord)
      from jsonb_array_elements(patch->'recent_worker_ids') with ordinality as t(elem, ord)
      where ord <= 8
        and (elem #>> '{}') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ), '{}'::uuid[]);
  else
    next_recent_workers := coalesce(existing.recent_worker_ids, '{}'::uuid[]);
  end if;

  if patch ? 'recent_searches' and jsonb_typeof(patch->'recent_searches') = 'array' then
    next_recent_searches := coalesce((
      select array_agg(left(trim(elem #>> '{}'), 120) order by ord)
      from jsonb_array_elements(patch->'recent_searches') with ordinality as t(elem, ord)
      where ord <= 8 and length(trim(coalesce(elem #>> '{}', ''))) > 0
    ), '{}'::text[]);
  else
    next_recent_searches := coalesce(existing.recent_searches, '{}'::text[]);
  end if;

  next_promo := case
    when patch ? 'saved_promo_code' then nullif(upper(left(trim(coalesce(patch->>'saved_promo_code', '')), 40)), '')
    else existing.saved_promo_code
  end;

  insert into public.user_preferences (
    profile_id, preferred_language, notifications_enabled,
    saved_addresses, active_address_id, saved_cards,
    recent_worker_ids, recent_searches, saved_promo_code
  )
  values (
    actor, next_lang, next_notif,
    next_addresses, next_active_addr, next_cards,
    next_recent_workers, next_recent_searches, next_promo
  )
  on conflict (profile_id) do update set
    preferred_language = excluded.preferred_language,
    notifications_enabled = excluded.notifications_enabled,
    saved_addresses = excluded.saved_addresses,
    active_address_id = excluded.active_address_id,
    saved_cards = excluded.saved_cards,
    recent_worker_ids = excluded.recent_worker_ids,
    recent_searches = excluded.recent_searches,
    saved_promo_code = excluded.saved_promo_code,
    updated_at = now()
  returning * into result_row;

  return to_jsonb(result_row);
end;
$$;

create or replace function public.get_my_preferences()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select baas_private.get_my_preferences();
$$;

create or replace function public.save_my_preferences(patch jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select baas_private.save_my_preferences(patch);
$$;

revoke execute on function
  baas_private.get_my_preferences(),
  public.get_my_preferences(),
  baas_private.save_my_preferences(jsonb),
  public.save_my_preferences(jsonb)
from public, anon, authenticated;

grant execute on function
  baas_private.get_my_preferences(),
  public.get_my_preferences(),
  baas_private.save_my_preferences(jsonb),
  public.save_my_preferences(jsonb)
to authenticated;

-- 6. Promotions catalog table (public read for active promos, service_role write)
create table if not exists public.promotions (
  id text primary key,
  code text not null unique,
  badge text not null,
  discount_pill text not null,
  title text not null,
  subtitle text not null,
  category text not null default 'all',
  image_url text not null,
  included text not null,
  valid_until text not null,
  eligibility text not null,
  terms text[] not null default '{}',
  discount_type text not null check (discount_type in ('flat', 'percent')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  max_discount_lkr numeric(10, 2),
  min_spend_lkr numeric(10, 2) not null default 0,
  original_price_lkr numeric(10, 2) not null default 0,
  discounted_price_lkr numeric(10, 2) not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.promotions enable row level security;
revoke all on public.promotions from public, anon, authenticated;
grant select on public.promotions to anon, authenticated;
grant all on public.promotions to service_role;

drop policy if exists anyone_can_view_active_promotions on public.promotions;
create policy anyone_can_view_active_promotions
  on public.promotions for select to anon, authenticated
  using (is_active = true);

insert into public.promotions (
  id, code, badge, discount_pill, title, subtitle, category, image_url,
  included, valid_until, eligibility, terms,
  discount_type, discount_value, max_discount_lkr, min_spend_lkr,
  original_price_lkr, discounted_price_lkr, is_active, sort_order
)
values
  (
    'promo-1', 'SPEND800', 'ACTIVE OFFER', 'LKR 200 OFF',
    'Spend LKR 800+ Save LKR 200',
    'Instant LKR 200 off any booking or gig over LKR 800 — no category restrictions',
    'all',
    'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=900',
    'Applies automatically at checkout on any service subtotal of LKR 800 or more',
    'December 31, 2026',
    'All Baas customers — any service category',
    array[
      'Minimum order subtotal of LKR 800 required.',
      'Valid on any service category across Sri Lanka.',
      'Cannot be combined with other promo codes.'
    ],
    'flat', 200, null, 800, 1200, 1000, true, 1
  ),
  (
    'promo-2', 'SAVE500', 'POPULAR DEAL', 'LKR 500 OFF',
    'Spend LKR 2,500+ Save LKR 500',
    'Flat LKR 500 instant reduction when your booking subtotal is LKR 2,500 or more',
    'all',
    'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=900',
    'Works across Plumbing, Electrical, AC, Carpentry, Cleaning & more',
    'December 31, 2026',
    'All Baas customers on orders LKR 2,500+',
    array[
      'Minimum order subtotal of LKR 2,500 required.',
      'Flat LKR 500 instant reduction at checkout.',
      'Cannot be combined with other promo codes.'
    ],
    'flat', 500, null, 2500, 3000, 2500, true, 2
  ),
  (
    'promo-3', 'BAAS30', 'MEGA SAVER', '30% OFF',
    'Spend LKR 3,500+ Get 30% Off',
    'Save 30% (up to LKR 800) on larger home projects over LKR 3,500',
    'all',
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=900',
    '30% discount up to LKR 800 on any booking or gig above LKR 3,500',
    'December 31, 2026',
    'All Baas customers on orders LKR 3,500+',
    array[
      'Minimum order subtotal of LKR 3,500 required.',
      '30% discount capped at LKR 800 per booking.',
      'Cannot be combined with other promo codes.'
    ],
    'percent', 30, 800, 3500, 3800, 3000, true, 3
  )
on conflict (id) do nothing;

-- 7. Editable review support + optional tip
drop function if exists public.submit_job_review(uuid, integer, text);
drop function if exists baas_private.submit_job_review(uuid, integer, text);

create or replace function baas_private.submit_job_review(
  job uuid,
  stars integer,
  feedback text,
  tip numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  result uuid;
  target_worker uuid;
  clean_tip numeric := greatest(0, coalesce(tip, 0));
begin
  if actor is null then
    raise exception 'A linked profile is required' using errcode = '42501';
  end if;

  insert into public.reviews (job_id, customer_id, worker_id, rating, comment, tip_lkr)
  select j.id, j.customer_id, j.worker_id, stars, nullif(trim(feedback), ''), round(clean_tip, 2)
  from public.jobs j
  where j.id = job
    and j.customer_id = actor
    and j.worker_id is not null
    and j.status in ('awaiting_balance', 'completed')
    and stars between 1 and 5
    and coalesce(length(trim(feedback)), 0) <= 4000
  on conflict (job_id) do update set
    rating = excluded.rating,
    comment = excluded.comment,
    tip_lkr = excluded.tip_lkr
  returning id, worker_id into result, target_worker;

  if result is null then
    raise exception 'Action unavailable for this record or input' using errcode = '42501';
  end if;

  update public.workers w
  set rating = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.worker_id = target_worker), w.rating)
  where w.id = target_worker;

  return result;
end;
$$;

create or replace function public.submit_job_review(
  job uuid,
  stars integer,
  feedback text,
  tip numeric default 0
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select baas_private.submit_job_review(job, stars, feedback, tip);
$$;

revoke execute on function
  baas_private.submit_job_review(uuid, integer, text, numeric),
  public.submit_job_review(uuid, integer, text, numeric)
from public, anon, authenticated;

grant execute on function
  baas_private.submit_job_review(uuid, integer, text, numeric),
  public.submit_job_review(uuid, integer, text, numeric)
to authenticated;

-- 8. Message read receipts RPC
create or replace function baas_private.mark_booking_messages_read(booking uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  updated_count integer := 0;
begin
  if actor is null or booking is null then
    return 0;
  end if;
  if not baas_private.can_read_job(booking, false) then
    raise exception 'Conversation unavailable' using errcode = '42501';
  end if;

  update public.messages m
  set read_at = now()
  where m.job_id = booking
    and m.sender_id <> actor
    and m.read_at is null;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

create or replace function public.mark_booking_messages_read(booking uuid)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select baas_private.mark_booking_messages_read(booking);
$$;

revoke execute on function
  baas_private.mark_booking_messages_read(uuid),
  public.mark_booking_messages_read(uuid)
from public, anon, authenticated;

grant execute on function
  baas_private.mark_booking_messages_read(uuid),
  public.mark_booking_messages_read(uuid)
to authenticated;

-- 9. Admin Promotions CRUD RPCs (service_role only)
create or replace function public.admin_list_promotions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order asc, p.created_at desc), '[]'::jsonb)
  from public.promotions p;
$$;

create or replace function public.admin_upsert_promotion(
  p_id text,
  p_code text,
  p_badge text,
  p_discount_pill text,
  p_title text,
  p_subtitle text,
  p_discount_type text,
  p_discount_value numeric,
  p_max_discount_lkr numeric default null,
  p_min_spend_lkr numeric default 0,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  out_row public.promotions%rowtype;
begin
  insert into public.promotions (
    id, code, badge, discount_pill, title, subtitle, category,
    image_url, included, valid_until, eligibility, terms,
    discount_type, discount_value, max_discount_lkr, min_spend_lkr, is_active
  )
  values (
    coalesce(nullif(trim(p_id), ''), 'promo-' || extract(epoch from now())::bigint::text),
    upper(trim(p_code)),
    trim(p_badge),
    trim(p_discount_pill),
    trim(p_title),
    trim(p_subtitle),
    'all',
    'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=900',
    trim(p_subtitle),
    'December 31, 2026',
    'All Baas customers',
    array[]::text[],
    p_discount_type,
    p_discount_value,
    p_max_discount_lkr,
    coalesce(p_min_spend_lkr, 0),
    coalesce(p_is_active, true)
  )
  on conflict (id) do update set
    code = excluded.code,
    badge = excluded.badge,
    discount_pill = excluded.discount_pill,
    title = excluded.title,
    subtitle = excluded.subtitle,
    discount_type = excluded.discount_type,
    discount_value = excluded.discount_value,
    max_discount_lkr = excluded.max_discount_lkr,
    min_spend_lkr = excluded.min_spend_lkr,
    is_active = excluded.is_active
  returning * into out_row;

  return to_jsonb(out_row);
end;
$$;

revoke execute on function
  public.admin_list_promotions(),
  public.admin_upsert_promotion(text, text, text, text, text, text, text, numeric, numeric, numeric, boolean)
from public, anon, authenticated;

grant execute on function
  public.admin_list_promotions(),
  public.admin_upsert_promotion(text, text, text, text, text, text, text, numeric, numeric, numeric, boolean)
to service_role;

notify pgrst, 'reload schema';

commit;
