begin;

-- Dedicated issue_reports table so "Report an Issue" messages from mobile
-- escalate directly to Baas Admins in addition to appearing in the job chat.

create table if not exists public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reporter_role text not null check (reporter_role in ('customer', 'worker', 'admin')),
  reason text not null,
  details text not null,
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  admin_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_issue_reports_job_id
  on public.issue_reports(job_id) where job_id is not null;

create index if not exists idx_issue_reports_reporter_id
  on public.issue_reports(reporter_id);

create index if not exists idx_issue_reports_status_created
  on public.issue_reports(status, created_at desc);

alter table public.issue_reports enable row level security;

drop policy if exists "Reporters can view their own issue reports" on public.issue_reports;
create policy "Reporters can view their own issue reports"
  on public.issue_reports
  for select
  to authenticated
  using (reporter_id = baas_private.current_profile_id());

drop policy if exists "Reporters can create their own issue reports" on public.issue_reports;
create policy "Reporters can create their own issue reports"
  on public.issue_reports
  for insert
  to authenticated
  with check (reporter_id = baas_private.current_profile_id());

grant select, insert on public.issue_reports to authenticated;
grant select, insert, update, delete on public.issue_reports to service_role;

create or replace function public.submit_issue_report(
  booking uuid,
  report_reason text,
  report_details text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := baas_private.current_profile_id();
  actor_role text;
  clean_reason text := coalesce(nullif(trim(report_reason), ''), 'Issue reported');
  clean_details text := nullif(trim(report_details), '');
  new_id uuid;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if clean_details is null or char_length(clean_details) > 2000 then
    raise exception 'Issue details must be between 1 and 2000 characters' using errcode = '22023';
  end if;

  select p.role into actor_role
  from public.profiles p
  where p.id = actor;

  if actor_role not in ('customer', 'worker', 'admin') then
    actor_role := 'customer';
  end if;

  if booking is not null then
    if not exists (
      select 1
      from public.jobs j
      left join public.workers w on w.id = j.worker_id
      where j.id = booking
        and (j.customer_id = actor or w.user_id = actor or actor_role = 'admin')
    ) then
      raise exception 'Booking not accessible' using errcode = '42501';
    end if;
  end if;

  insert into public.issue_reports (job_id, reporter_id, reporter_role, reason, details)
  values (booking, actor, actor_role, left(clean_reason, 200), clean_details)
  returning id into new_id;

  return new_id;
end;
$$;

revoke execute on function public.submit_issue_report(uuid, text, text) from public, anon;
grant execute on function public.submit_issue_report(uuid, text, text) to authenticated, service_role;

create or replace function public.admin_list_issue_reports()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', ir.id,
      'source', 'issue_reports',
      'job_id', ir.job_id,
      'job_title', j.title,
      'job_status', j.status,
      'job_area', j.area,
      'reporter_id', ir.reporter_id,
      'reporter_role', ir.reporter_role,
      'reporter_name', rp.full_name,
      'reporter_email', rp.email,
      'reporter_phone', rp.phone,
      'customer_name', cp.full_name,
      'customer_email', cp.email,
      'worker_name', coalesce(w.full_name, j.request_worker_name),
      'worker_email', wp.email,
      'reason', ir.reason,
      'details', ir.details,
      'status', ir.status,
      'admin_note', ir.admin_note,
      'resolved_at', ir.resolved_at,
      'created_at', ir.created_at,
      'updated_at', ir.updated_at
    ) as row_data,
    ir.created_at
    from public.issue_reports ir
    left join public.profiles rp on rp.id = ir.reporter_id
    left join public.jobs j on j.id = ir.job_id
    left join public.profiles cp on cp.id = j.customer_id
    left join public.workers w on w.id = j.worker_id
    left join public.profiles wp on wp.id = w.user_id
    order by ir.created_at desc
    limit 250
  ) sub;
$$;

create or replace function public.admin_update_issue_report(
  target_report uuid,
  new_status text,
  note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_row public.issue_reports%rowtype;
begin
  if new_status not in ('open', 'investigating', 'resolved', 'dismissed') then
    raise exception 'Invalid issue report status' using errcode = '22023';
  end if;

  update public.issue_reports
  set status = new_status,
      admin_note = coalesce(nullif(trim(note), ''), admin_note),
      resolved_at = case
        when new_status in ('resolved', 'dismissed') then coalesce(resolved_at, now())
        else null
      end,
      updated_at = now()
  where id = target_report
  returning * into updated_row;

  if not found then
    raise exception 'Issue report not found' using errcode = 'P0002';
  end if;

  return to_jsonb(updated_row);
end;
$$;

revoke execute on function
  public.admin_list_issue_reports(),
  public.admin_update_issue_report(uuid, text, text)
from public, anon, authenticated;

grant execute on function
  public.admin_list_issue_reports(),
  public.admin_update_issue_report(uuid, text, text)
to service_role;

notify pgrst, 'reload schema';

commit;
