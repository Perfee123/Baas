-- Run as the database owner in a disposable database after Phase 0A and Phase 2.
-- Four Clerk identities are simulated with verified PostgREST JWT claims.
begin;

create function pg_temp.check_result(ok boolean, description text) returns void
language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', description; end if;
end;
$$;

create function pg_temp.expect_failure(command text, expected_code text) returns void
language plpgsql as $$
begin
  execute command;
  raise exception 'Expected error %: %', expected_code, command;
exception when others then
  if sqlstate <> expected_code then raise; end if;
end;
$$;

create function pg_temp.use_account(subject text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'iss', 'https://baas-phase2.example.invalid', 'sub', subject, 'role', 'authenticated')::text, true);
$$;

insert into baas_private.clerk_issuers (issuer) values ('https://baas-phase2.example.invalid');
insert into public.profiles (id, role, role_selected, onboarding_completed, phone, home_address) values
  ('91000000-0000-0000-0000-000000000001', 'customer', true, true, '+94771234567', 'Customer A private address'),
  ('91000000-0000-0000-0000-000000000002', 'customer', true, true, '+94772345678', 'Customer B private address'),
  ('91000000-0000-0000-0000-000000000003', 'worker', true, true, null, null),
  ('91000000-0000-0000-0000-000000000004', 'worker', true, true, null, null);
insert into baas_private.profile_identities (issuer, subject, profile_id, link_source) values
  ('https://baas-phase2.example.invalid', 'user_CustomerA', '91000000-0000-0000-0000-000000000001', 'verified_backfill'),
  ('https://baas-phase2.example.invalid', 'user_CustomerB', '91000000-0000-0000-0000-000000000002', 'verified_backfill'),
  ('https://baas-phase2.example.invalid', 'user_WorkerA', '91000000-0000-0000-0000-000000000003', 'verified_backfill'),
  ('https://baas-phase2.example.invalid', 'user_WorkerB', '91000000-0000-0000-0000-000000000004', 'verified_backfill');
insert into public.service_categories (id, slug, name, base_hourly_rate_lkr)
values ('92000000-0000-0000-0000-000000000001', 'phase2-test', 'Plumbing fixture', 1000);
insert into public.workers (id, user_id, full_name, category_id, hourly_rate_lkr, location_area, bio, is_verified, is_available, approved_at) values
  ('93000000-0000-0000-0000-000000000003', '91000000-0000-0000-0000-000000000003', 'Worker A', '92000000-0000-0000-0000-000000000001', 1000, 'Colombo', 'Fixture A', true, true, now()),
  ('93000000-0000-0000-0000-000000000004', '91000000-0000-0000-0000-000000000004', 'Worker B', '92000000-0000-0000-0000-000000000001', 1000, 'Colombo', 'Fixture B', true, true, now());

-- Even a broad permissive policy on the host cannot override the new boundaries.
create policy phase2_test_broad_policy on storage.objects for all to public using (true) with check (true);

\set a '94000000-0000-0000-0000-000000000001'
\set b '94000000-0000-0000-0000-000000000002'
\set rejected '94000000-0000-0000-0000-000000000003'
\set duplicate '94000000-0000-0000-0000-000000000004'
\set worker_a '93000000-0000-0000-0000-000000000003'
\set worker_b '93000000-0000-0000-0000-000000000004'
\set photo '91000000-0000-0000-0000-000000000001/94000000-0000-0000-0000-000000000001/95000000-0000-0000-0000-000000000001.jpg'
\set unshared_photo '91000000-0000-0000-0000-000000000001/94000000-0000-0000-0000-000000000001/95000000-0000-0000-0000-000000000002.jpg'

set local role authenticated;
select pg_temp.use_account('user_CustomerA');
insert into storage.objects (bucket_id, name) values ('direct-request-photos', :'photo'), ('direct-request-photos', :'unshared_photo');
select pg_temp.check_result(public.create_direct_booking(:'a', :'worker_a', 'Fix the sink', 'Colombo', '1 Private Street',
  now() + interval '1 day', array[:'photo']) = :'a', 'customer can hire an approved worker with explicitly shared photo');
select pg_temp.check_result(public.create_direct_booking(:'a', :'worker_a', 'Fix the sink', 'Colombo', '1 Private Street',
  now() + interval '1 day', array[:'photo']) = :'a', 'same submission retries to same ID');
select pg_temp.expect_failure(format('select public.create_direct_booking(%L,%L,%L,%L,%L,null,array[%L])',
  :'rejected', :'worker_a', 'Fix a tap', 'Colombo', '1 Private Street', :'unshared_photo'), '42501');
select public.create_direct_booking(:'rejected', :'worker_a', 'Fix a tap', 'Colombo', '1 Private Street', null, '{}');
select pg_temp.check_result(public.create_direct_booking(:'duplicate', :'worker_a', 'Fix a tap', 'Colombo', '1 Private Street', null, '{}') = :'rejected',
  'equivalent open request from another device reuses the booking');
select public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000001', 'send_message', '{"content":"The sink is leaking."}');
select public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000001', 'send_message', '{"content":"The sink is leaking."}');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'accept_request'), '55000');
select pg_temp.expect_failure('update public.jobs set payment_status = ''paid''', '42501');
select pg_temp.expect_failure('update public.jobs set worker_id = null', '42501');
select pg_temp.expect_failure('insert into public.booking_events default values', '42501');
select pg_temp.expect_failure('update public.booking_quotations set decision = ''accepted''', '42501');

select pg_temp.use_account('user_CustomerB');
select public.create_direct_booking(:'b', :'worker_b', 'Fix a shower', 'Galle', '2 Private Street', null, '{}');
select pg_temp.check_result(public.get_direct_booking(:'a') is null, 'Customer B cannot open Customer A request');
select pg_temp.check_result((select count(*) from public.messages where job_id = :'a') = 0, 'Customer B cannot read chat');
select pg_temp.check_result((select count(*) from storage.objects where name = :'photo') = 0, 'Customer B cannot read shared photo');
select pg_temp.expect_failure(format('insert into storage.objects(bucket_id,name) values (%L,%L)', 'direct-request-photos', :'photo'), '42501');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'cancel_request'), '42501');

select pg_temp.use_account('user_WorkerB');
select pg_temp.check_result((select count(id) from public.jobs where is_direct_request) = 1, 'Worker B sees only assigned request');
select pg_temp.check_result(public.get_direct_booking(:'a') is null, 'Worker B cannot open Worker A request');
select pg_temp.check_result((select count(id) from public.booking_events where job_id = :'a') = 0, 'Worker B cannot read event history');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'accept_request'), '42501');

select pg_temp.use_account('user_WorkerA');
select pg_temp.check_result((select count(id) from public.jobs where is_direct_request and status = 'discussing') = 2, 'Worker A receives requests');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'area' = 'Colombo' and
  public.get_direct_booking(:'a')->>'address' is null and public.get_direct_booking(:'b') is null, 'only assigned brief and approximate location are shared');
select pg_temp.expect_failure('select address from public.jobs', '42501');
select pg_temp.check_result((select count(id) from public.profiles where phone = '+94771234567') = 0, 'customer profile phone is private');
select pg_temp.check_result((select count(*) from storage.objects where bucket_id = 'direct-request-photos') = 1,
  'assigned worker sees the attached photo but not an unshared staged object');
select pg_temp.check_result((select count(*) from public.messages where job_id = :'a') = 1, 'worker sees exactly one copy of customer message');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'send_message', '{"content":"I can inspect that."}');
select public.act_on_direct_booking(:'rejected', gen_random_uuid(), 'reject_request', '{"content":"Unavailable this week"}');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'rejected', 'accept_request'), '55000');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'submit_quotation'), '55000');
select pg_temp.expect_failure(format('select public.change_job_state(%L,%L)', :'a', 'accept'), '42501');
select pg_temp.expect_failure(format('select public.send_job_message(%L,%L)', :'a', 'legacy'), '42501');

select public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000002', 'accept_request') as accept_event \gset
select pg_temp.check_result(public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000002', 'accept_request') = :'accept_event',
  'worker acceptance is idempotent');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'discussing' and public.get_direct_booking(:'a')->>'address' is null,
  'worker acceptance keeps discussing and does not reveal exact address');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'start_work'), '55000');

\set q1_input '{"total_lkr":4200,"duration_minutes":90,"work_description":"Replace the tap"}'
\set q2_input '{"total_lkr":4500,"duration_minutes":120,"work_description":"Replace the tap and fitting","notes":"Parts included"}'
\set q3_input '{"total_lkr":4100,"duration_minutes":120,"work_description":"Replace the tap and fitting"}'
\set q4_input '{"total_lkr":4299.99,"duration_minutes":110,"work_description":"Replace the tap and fitting"}'
select public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000003', 'submit_quotation', :'q1_input') as q1 \gset
select pg_temp.check_result(public.act_on_direct_booking(:'a', '96000000-0000-0000-0000-000000000003', 'submit_quotation', :'q1_input') = :'q1',
  'same quotation submission retries to same version');
select pg_temp.check_result(public.act_on_direct_booking(:'a', gen_random_uuid(), 'submit_quotation', :'q1_input') = :'q1',
  'duplicate quotation terms keep one active version');
select pg_temp.check_result((select count(id) from public.booking_events where job_id = :'a' and action = 'submit_quotation') = 1,
  'duplicate quote attempts do not add audit events');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'submit_quotation', :'q2_input') as q2 \gset

select pg_temp.use_account('user_CustomerA');
select pg_temp.check_result(public.create_direct_booking(:'duplicate', :'worker_a', 'Fix a tap', 'Colombo', '1 Private Street', null, '{}') = :'rejected',
  'replaying a request alias after rejection does not reopen it');
select pg_temp.check_result(public.get_direct_booking(:'rejected')->'job'->>'rejection_reason' = 'Unavailable this week', 'customer sees rejection reason on refresh');
select pg_temp.check_result((select count(*) from public.messages where job_id = :'a') = 2, 'customer sees both sides of conversation');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L,jsonb_build_object(%L,%L))',
  :'a', 'accept_quotation', 'quotation_id', :'q1'), '55000');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'decline_quotation', jsonb_build_object('quotation_id', :'q2'));
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L,jsonb_build_object(%L,%L))',
  :'a', 'accept_quotation', 'quotation_id', :'q2'), '55000');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'discussing', 'decline keeps the request open');

select pg_temp.use_account('user_WorkerA');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'submit_quotation', :'q3_input') as q3 \gset
select pg_temp.use_account('user_CustomerA');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'accept_quotation', jsonb_build_object('quotation_id', :'q3'));
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'awaiting_deposit', 'accepting latest quote reaches deposit gate');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'confirm_work'), '55000');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'record_deposit'), '22023');

select pg_temp.use_account('user_WorkerA');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'awaiting_deposit' and
  public.get_direct_booking(:'a')->'quotations'->0->>'decision' = 'accepted' and public.get_direct_booking(:'a')->>'address' is null,
  'worker refresh sees accepted quote and deposit gate, while exact address remains private');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'submit_quotation', :'q4_input') as q4 \gset
select pg_temp.use_account('user_CustomerA');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'discussing' and
  public.get_direct_booking(:'a')->'quotations'->0->>'decision' is null and
  public.get_direct_booking(:'a')->'quotations'->1->>'decision' = 'accepted', 'revision preserves past acceptance and requires a new decision');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L,jsonb_build_object(%L,%L))',
  :'a', 'accept_quotation', 'quotation_id', :'q3'), '55000');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'accept_quotation', jsonb_build_object('quotation_id', :'q4'));

select pg_temp.use_account('user_WorkerB');
select pg_temp.check_result((select count(*) from public.booking_quotations where job_id = :'a') = 0, 'Worker B cannot read quotations');
select pg_temp.use_account('user_CustomerB');
select pg_temp.check_result((select count(*) from public.booking_quotations where job_id = :'a') = 0, 'Customer B cannot read quotations');

reset role;
select pg_temp.check_result((select payment_status from public.jobs where id = :'a') = 'unpaid', 'no action set the payment status');
-- Fixture represents a future backend-recorded deposit. No app action can set this state.
update public.jobs set status = 'confirmed' where id = :'a';
set local role authenticated;
select pg_temp.use_account('user_WorkerA');
select pg_temp.check_result(public.get_direct_booking(:'a')->>'address' = '1 Private Street', 'confirmed booking shares exact address with assigned worker');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'start_work');
select pg_temp.expect_failure(format('select public.change_job_state(%L,%L)', :'a', 'finish'), '42501');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'finish_work');
select pg_temp.use_account('user_CustomerA');
select public.act_on_direct_booking(:'a', gen_random_uuid(), 'confirm_work');
select pg_temp.check_result(public.get_direct_booking(:'a')->'job'->>'status' = 'awaiting_balance', 'work completion reaches deferred balance stage');
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'a', 'cancel_request'), '55000');

reset role;
set local role anon;
select pg_temp.expect_failure(format('select public.get_direct_booking(%L)', :'a'), '42501');
select pg_temp.check_result((select count(*) from storage.objects where bucket_id = 'direct-request-photos') = 0, 'anonymous role cannot read photos');
reset role;
select pg_temp.check_result((select count(*) from public.booking_events where job_id = :'a' and actor_id is not null
    and created_at is not null) = 12, 'request actions write one audit event each with actor and timestamp');

rollback;
