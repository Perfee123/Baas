-- Run with psql -v ON_ERROR_STOP=1 as owner in a disposable database after Phase 3.
-- The concurrency test uses two real sessions and leaves committed fixtures in that database.
begin;

create function pg_temp.check_result(ok boolean, description text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', description; end if;
end;
$$;

create function pg_temp.expect_failure(command text, expected_code text) returns void language plpgsql as $$
begin
  execute command;
  raise exception 'Expected error %: %', expected_code, command;
exception when others then
  if sqlstate <> expected_code then raise; end if;
end;
$$;

create function pg_temp.use_account(subject text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'iss', 'https://baas-phase3.example.invalid', 'sub', subject, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.check_booking(booking uuid, expected_status text, expected_payment text)
returns void language sql as $$
  select pg_temp.check_result(
    public.get_direct_booking(booking)->'job'->>'status' = expected_status
      and public.get_direct_booking(booking)->'payment'->>'status' = expected_payment,
    'expected booking/payment status ' || expected_status || '/' || expected_payment);
$$;

insert into baas_private.clerk_issuers (issuer) values ('https://baas-phase3.example.invalid');
insert into public.profiles (id, role, role_selected, onboarding_completed) values
  ('a1000000-0000-0000-0000-000000000001', 'customer', true, true),
  ('a1000000-0000-0000-0000-000000000002', 'customer', true, true),
  ('a1000000-0000-0000-0000-000000000003', 'worker', true, true),
  ('a1000000-0000-0000-0000-000000000004', 'worker', true, true);
insert into baas_private.profile_identities (issuer, subject, profile_id, link_source)
select 'https://baas-phase3.example.invalid', subject, profile_id::uuid, 'verified_backfill'
from (values
  ('user_PayCustomer', 'a1000000-0000-0000-0000-000000000001'),
  ('user_OtherCustomer', 'a1000000-0000-0000-0000-000000000002'),
  ('user_PayWorker', 'a1000000-0000-0000-0000-000000000003'),
  ('user_OtherWorker', 'a1000000-0000-0000-0000-000000000004')
) fixtures(subject, profile_id);
insert into public.service_categories (id, slug, name, base_hourly_rate_lkr)
values ('a2000000-0000-0000-0000-000000000001', 'phase3-test', 'Phase 3 fixture', 1000);
insert into public.workers (id, user_id, full_name, category_id, hourly_rate_lkr, location_area, bio, is_verified, is_available, approved_at) values
  ('a3000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000003', 'Payment Worker',
    'a2000000-0000-0000-0000-000000000001', 1000, 'Colombo', 'Fixture', true, true, now()),
  ('a3000000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000004', 'Other Worker',
    'a2000000-0000-0000-0000-000000000001', 1000, 'Colombo', 'Fixture', true, true, now());

\set job 'a4000000-0000-0000-0000-000000000001'
\set cancelled 'a4000000-0000-0000-0000-000000000002'
\set disputed 'a4000000-0000-0000-0000-000000000003'
\set concurrent 'a4000000-0000-0000-0000-000000000004'
\set worker 'a3000000-0000-0000-0000-000000000003'
\set terms '{"total_lkr":4500.75,"deposit_lkr":1250.30,"duration_minutes":90,"work_description":"Install sink"}'
\set revised '{"total_lkr":4500.75,"deposit_lkr":1000.25,"duration_minutes":90,"work_description":"Install sink"}'
\set missing_deposit '{"total_lkr":4500.75,"duration_minutes":90,"work_description":"Install sink"}'
\set deposit_failed 'a5000000-0000-0000-0000-000000000001'
\set deposit_ok 'a5000000-0000-0000-0000-000000000002'
\set balance_failed 'a5000000-0000-0000-0000-000000000003'
\set balance_ok 'a5000000-0000-0000-0000-000000000004'
select to_regclass('public.booking_notifications') is not null as test_worker_tools \gset

set local role authenticated;
select pg_temp.use_account('user_PayCustomer');
select public.create_direct_booking(job, :'worker', brief, 'Colombo', 'Test private address', null, '{}')
from (values
  (:'job'::uuid, 'Test payment lifecycle'),
  (:'cancelled'::uuid, 'Test cancelled payment'),
  (:'disputed'::uuid, 'Test disputed payment'),
  (:'concurrent'::uuid, 'Test concurrent payment')
) requests(job, brief);

reset role;
update public.jobs set upfront_requested_lkr = 1250.30 where id = :'concurrent';
set local role authenticated;
select pg_temp.use_account('user_PayWorker');
select public.act_on_direct_booking(job, gen_random_uuid(), 'accept_request')
from (values (:'job'::uuid), (:'cancelled'::uuid), (:'disputed'::uuid), (:'concurrent'::uuid)) requests(job);
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'submit_quotation', :'missing_deposit') as old_quote \gset
select public.act_on_direct_booking(:'cancelled', gen_random_uuid(), 'submit_quotation', :'terms') as cancelled_quote \gset
select public.act_on_direct_booking(:'disputed', gen_random_uuid(), 'submit_quotation', :'terms') as disputed_quote \gset
select public.act_on_direct_booking(:'concurrent', gen_random_uuid(), 'submit_quotation', :'missing_deposit') as concurrent_quote \gset

select pg_temp.use_account('user_PayCustomer');
select public.act_on_direct_booking(job, gen_random_uuid(), 'accept_quotation', jsonb_build_object('quotation_id', quote))
from (values
  (:'job'::uuid, :'old_quote'::uuid), (:'cancelled'::uuid, :'cancelled_quote'::uuid),
  (:'disputed'::uuid, :'disputed_quote'::uuid), (:'concurrent'::uuid, :'concurrent_quote'::uuid)
) requests(job, quote);
select pg_temp.check_result((public.get_direct_booking(:'concurrent')->'payment'->>'deposit_minor_units')::bigint = 125030,
  'quotation without a proposed deposit uses the fixed amount already configured on the job');
select pg_temp.check_booking(:'job', 'awaiting_deposit', 'unpaid');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),1,%L,%L)',
  :'job', 'deposit', 'succeeded'), '55000');
select public.act_on_direct_booking(:'cancelled', gen_random_uuid(), 'cancel_request');

reset role;
update public.jobs set status = 'disputed' where id = :'disputed';
set local role authenticated;
select pg_temp.use_account('user_PayCustomer');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),1,%L,%L)',
  :'cancelled', 'deposit', 'succeeded'), '55000');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),1,%L,%L)',
  :'disputed', 'deposit', 'succeeded'), '55000');

select pg_temp.use_account('user_PayWorker');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'submit_quotation', :'terms') as quote2 \gset
select pg_temp.expect_failure(format('select public.act_on_direct_booking(%L,gen_random_uuid(),%L)', :'job', 'start_work'), '55000');
select pg_temp.use_account('user_PayCustomer');
select pg_temp.check_booking(:'job', 'discussing', 'unpaid');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),2,%L,%L)',
  :'job', 'deposit', 'succeeded'), '55000');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'accept_quotation', jsonb_build_object('quotation_id', :'quote2'));

select pg_temp.use_account('user_PayWorker');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'submit_quotation', :'revised') as quote3 \gset
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'deposit', 'succeeded'), '42501');
select pg_temp.use_account('user_OtherCustomer');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'deposit', 'succeeded'), '42501');
select pg_temp.check_result(baas_private.direct_booking_payment_summary(:'job') is null, 'unrelated customer cannot read summary');
select pg_temp.use_account('user_PayCustomer');
select pg_temp.check_booking(:'job', 'discussing', 'unpaid');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'accept_quotation', jsonb_build_object('quotation_id', :'quote3'));
select pg_temp.check_result((public.get_direct_booking(:'job')->'payment'->>'deposit_minor_units')::bigint = 100025,
  'the revised and accepted fixed deposit is locked in minor units');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),2,%L,%L)',
  :'job', 'deposit', 'succeeded'), '55000');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'balance', 'succeeded'), '55000');
select pg_temp.expect_failure('insert into public.simulated_payment_transactions default values', '42501');
select pg_temp.expect_failure('update public.simulated_payment_transactions set outcome = ''succeeded''', '42501');
select pg_temp.expect_failure('delete from public.simulated_payment_transactions', '42501');
select pg_temp.expect_failure('select request_key from public.simulated_payment_transactions', '42501');
select pg_temp.expect_failure('update public.jobs set payment_status = ''paid''', '42501');

select public.simulate_booking_payment(:'job', :'deposit_failed', 3, 'deposit', 'failed') as first_deposit \gset
select pg_temp.check_result(public.simulate_booking_payment(:'job', :'deposit_failed', 3, 'deposit', 'failed') = :'first_deposit'::jsonb,
  'replay returns the original failed deposit');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,%L,3,%L,%L)',
  :'job', :'deposit_failed', 'deposit', 'succeeded'), '22023');
select pg_temp.check_booking(:'job', 'awaiting_deposit', 'unpaid');
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job'
  and outcome = 'failed' and stage = 'deposit' and amount_minor_units = 100025 and is_simulated) = 1, 'failed deposit recorded once');

\if :test_worker_tools
select pg_temp.expect_failure('select public.worker_earnings(''daily'')', '42501');
select pg_temp.expect_failure('select public.set_worker_availability(true)', '42501');
select pg_temp.expect_failure('select public.reserve_booking_ai(repeat(''a'',64),gen_random_uuid())', '42501');
select pg_temp.use_account('user_PayWorker');
select pg_temp.check_result(public.worker_earnings('daily')->>'lifetime' = '0', 'failed payments do not contribute to earnings');
select public.worker_earnings('daily')->>'outstanding' as outstanding_before \gset
select pg_temp.check_result(public.set_worker_availability(false) = false, 'worker pauses new hires');
select pg_temp.check_result(not is_available, 'worker availability persists in directory') from public.worker_directory where id=:'worker';
select pg_temp.check_result(public.booking_ai_context(:'job','quote')->>'issue' is not null, 'unavailable worker can still analyse own accepted request');
select pg_temp.use_account('user_PayCustomer');
select pg_temp.expect_failure(format('select public.create_direct_booking(gen_random_uuid(),%L,%L,%L,%L,null,''{}'')',
  :'worker', 'A new request while the worker is unavailable', 'Colombo', 'Private test address'), '42501');
select pg_temp.expect_failure(format('select public.booking_ai_context(%L,%L)', :'job', 'quote'), '42501');
select public.act_on_direct_booking(:'job', 'a6000000-0000-0000-0000-000000000001', 'send_message', '{"content":"Existing chat still works"}');
select public.act_on_direct_booking(:'job', 'a6000000-0000-0000-0000-000000000001', 'send_message', '{"content":"Existing chat still works"}');
select pg_temp.check_result(public.booking_ai_context(:'job','translate','a6000000-0000-0000-0000-000000000001')->>'text'
  = 'Existing chat still works', 'customer may translate a message in their own booking');
select pg_temp.use_account('user_OtherCustomer');
select pg_temp.expect_failure(format('select public.booking_ai_context(%L,%L,%L)', :'job','translate',
  'a6000000-0000-0000-0000-000000000001'), '42501');
select pg_temp.check_result((select count(id) from public.booking_notifications where job_id=:'job') = 0,
  'other customer cannot read any booking notification');
select pg_temp.use_account('user_PayWorker');
select id as message_notice from public.booking_notifications where kind='message_received' and job_id=:'job' \gset
select pg_temp.check_result((select count(id) from public.booking_notifications where job_id=:'job' and kind='message_received')=1,
  'one notification is generated after an idempotent message replay');
select pg_temp.use_account('user_PayCustomer');
select public.mark_booking_notification(:'message_notice');
select pg_temp.use_account('user_PayWorker');
select pg_temp.check_result((select read_at is null from public.booking_notifications where id=:'message_notice'),
  'customer cannot mark a worker notification read');
select public.mark_booking_notification(:'message_notice');
select pg_temp.check_result((select read_at is not null from public.booking_notifications where id=:'message_notice'),
  'recipient can mark their notification read');
select public.mark_booking_notification();
select pg_temp.check_result((select count(id) from public.booking_notifications where read_at is null)=0,
  'mark all clears only the current workspace unread count');
select pg_temp.use_account('user_PayCustomer');
\endif

select public.simulate_booking_payment(:'job', :'deposit_ok', 3, 'deposit', 'succeeded') as paid_deposit \gset
select pg_temp.check_booking(:'job', 'confirmed', 'partially_paid');
select pg_temp.check_result(public.simulate_booking_payment(:'job', :'deposit_ok', 3, 'deposit', 'succeeded') = :'paid_deposit'::jsonb,
  'duplicate successful deposit request returns original');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'deposit', 'succeeded'), '55000');

select pg_temp.use_account('user_PayWorker');
select pg_temp.check_booking(:'job', 'confirmed', 'partially_paid');
\if :test_worker_tools
select pg_temp.check_result(public.worker_earnings('weekly')->>'lifetime' = '100025'
  and (public.worker_earnings('weekly')->>'outstanding')::bigint = :'outstanding_before'::bigint - 100025,
  'successful deposit reduces outstanding exactly once');
\endif
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job') = 2,
  'assigned worker can read both deposit attempts');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'start_work');
select pg_temp.check_booking(:'job', 'in_progress', 'partially_paid');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'finish_work');
select pg_temp.check_booking(:'job', 'awaiting_customer_confirmation', 'partially_paid');

select pg_temp.use_account('user_PayCustomer');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'balance', 'succeeded'), '55000');
select public.act_on_direct_booking(:'job', gen_random_uuid(), 'confirm_work');
select pg_temp.check_booking(:'job', 'awaiting_balance', 'partially_paid');
select public.simulate_booking_payment(:'job', :'balance_failed', 3, 'balance', 'failed') as first_balance \gset
select pg_temp.check_result(public.simulate_booking_payment(:'job', :'balance_failed', 3, 'balance', 'failed') = :'first_balance'::jsonb,
  'replay returns the original failed balance');
select pg_temp.check_booking(:'job', 'awaiting_balance', 'partially_paid');
select public.simulate_booking_payment(:'job', :'balance_ok', 3, 'balance', 'succeeded') as paid_balance \gset
select pg_temp.check_booking(:'job', 'completed', 'paid');
select pg_temp.check_result(public.simulate_booking_payment(:'job', :'balance_ok', 3, 'balance', 'succeeded') = :'paid_balance'::jsonb,
  'duplicate successful balance returns original');
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'balance', 'succeeded'), '55000');
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job') = 4,
  'customer sees exactly four payment attempts');
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job'
  and stage = 'balance' and amount_minor_units = 350050 and quotation_version = 3) = 2, 'both balance outcomes use locked total minus deposit');
select pg_temp.check_result((select count(id) from public.booking_events where job_id = :'job'
  and action in ('simulated_deposit_succeeded', 'simulated_balance_succeeded')) = 2, 'each successful stage advances the lifecycle once');

select pg_temp.use_account('user_PayWorker');
select pg_temp.check_booking(:'job', 'completed', 'paid');
\if :test_worker_tools
select pg_temp.check_result(public.worker_earnings('monthly')->>'lifetime' = '450075'
  and public.worker_earnings('monthly')->>'completed' = '1'
  and jsonb_array_length(public.worker_earnings('monthly',payment_stage=>'balance')->'history') = 2,
  'earnings total includes only success while filtered history includes failed balance attempts');
select pg_temp.check_result((select count(id) from public.booking_notifications where job_id=:'job'
  and kind in ('deposit_received','balance_received')) = 2, 'worker receives one notification per successful stage');
select pg_temp.check_result(public.set_worker_availability(true) = true, 'worker can resume availability');
\endif
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job') = 4,
  'assigned worker sees matching payment history after completion');
select pg_temp.use_account('user_OtherWorker');
\if :test_worker_tools
select pg_temp.check_result(public.worker_earnings('daily')->>'lifetime' = '0', 'another worker cannot see the first worker earnings');
select pg_temp.check_result((select count(id) from public.booking_notifications where job_id=:'job') = 0,
  'another worker cannot read the first worker notifications');
\endif
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job') = 0, 'unassigned worker cannot read history');
select pg_temp.use_account('user_OtherCustomer');
select pg_temp.check_result((select count(id) from public.simulated_payment_transactions where job_id = :'job') = 0, 'other customer cannot read history');
reset role;
set local role anon;
select pg_temp.expect_failure(format('select public.simulate_booking_payment(%L,gen_random_uuid(),3,%L,%L)',
  :'job', 'deposit', 'succeeded'), '42501');
select pg_temp.expect_failure('select id from public.simulated_payment_transactions', '42501');
reset role;
select pg_temp.expect_failure('delete from public.simulated_payment_transactions', '55000');
select pg_temp.check_result((select count(*) from public.simulated_payment_transactions where job_id in (:'cancelled', :'disputed')) = 0,
  'ineligible bookings produced no payment attempts');

-- This extension is test-only. The migration has no extension or external service dependency.
create extension if not exists dblink with schema public;
commit;

select format('dbname=%L port=%s user=%L %s', current_database(), current_setting('port'), current_user,
  case when inet_server_addr() is null then '' else format('host=%L', host(inet_server_addr())) end) as test_dsn \gset
select public.dblink_connect('first', :'test_dsn' || ' application_name=baas_payment_race_first');
select public.dblink_connect('second', :'test_dsn' || ' application_name=baas_payment_race_second');
select public.dblink_exec(connection, 'begin')
from (values ('first'), ('second')) sessions(connection);
select public.dblink_exec(connection, 'set local role authenticated')
from (values ('first'), ('second')) sessions(connection);
select public.dblink_exec(connection, 'set local request.jwt.claims = ''{"iss":"https://baas-phase3.example.invalid","sub":"user_PayCustomer","role":"authenticated"}''')
from (values ('first'), ('second')) sessions(connection);

select pg_temp.check_result(receipt->>'outcome' = 'succeeded', 'first session records deposit and holds booking lock')
from public.dblink('first', format('select public.simulate_booking_payment(%L,gen_random_uuid(),1,%L,%L)',
  :'concurrent', 'deposit', 'succeeded')) as result(receipt jsonb);
select public.dblink_send_query('second', format('select public.simulate_booking_payment(%L,gen_random_uuid(),1,%L,%L)',
  :'concurrent', 'deposit', 'succeeded'));
do $$
begin
  for i in 1..100 loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity where application_name = 'baas_payment_race_second' and wait_event_type = 'Lock') then
      return;
    end if;
    perform pg_sleep(0.02);
  end loop;
  raise exception 'Second deposit did not wait on the first transaction';
end;
$$;
select public.dblink_exec('first', 'commit');
set client_min_messages = warning;
select pg_temp.check_result(count(*) = 0, 'the concurrent request receives no successful receipt')
from public.dblink_get_result('second', false) as result(receipt jsonb);
reset client_min_messages;
select pg_temp.check_result(public.dblink_error_message('second') like '%Booking is not awaiting a deposit%',
  'the waiting request was rejected by the refreshed booking status');
select public.dblink_disconnect('second');
select public.dblink_disconnect('first');
select pg_temp.check_result((select count(*) from public.simulated_payment_transactions where job_id = :'concurrent'
  and stage = 'deposit' and outcome = 'succeeded') = 1, 'exactly one concurrent deposit persisted');
select pg_temp.check_result((select status = 'confirmed' and payment_status = 'partially_paid' from public.jobs
  where id = :'concurrent'), 'concurrent deposit advanced booking once');
\echo Phase 3 simulated payment lifecycle, authorization and concurrency passed
