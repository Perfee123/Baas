-- Run as database owner against a disposable Supabase-compatible database.
begin;

create function pg_temp.check_result(ok boolean, description text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', description; end if;
end;
$$;

create function pg_temp.expect_denial(statement text, expected text default '42501') returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected denial: %', statement;
exception when others then
  if sqlstate <> expected then raise; end if;
end;
$$;

create function pg_temp.login(subject text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('iss', 'https://worker-registration.example.invalid',
    'sub', subject, 'role', 'authenticated', 'unsafe_metadata', jsonb_build_object('is_verified', true))::text, true);
$$;

insert into baas_private.clerk_issuers (issuer, provisioning_enabled) values ('https://worker-registration.example.invalid', true);
insert into public.service_categories (id, slug, name, base_hourly_rate_lkr) values
  ('b2100000-0000-0000-0000-000000000001', 'registration-primary', 'Primary trade', 1000),
  ('b2100000-0000-0000-0000-000000000002', 'registration-secondary', 'Secondary trade', 1000);

\set categories '{b2100000-0000-0000-0000-000000000001,b2100000-0000-0000-0000-000000000002}'

set local role authenticated;
select pg_temp.login('user_NewWorker');
select pg_temp.check_result((select not role_selected and not onboarding_completed from public.get_or_create_profile()), 'Clerk provisions a fresh profile');
select pg_temp.check_result((select role = 'worker' and role_selected and not onboarding_completed from public.choose_worker_role()), 'worker may select Worker');
select pg_temp.check_result((select role = 'customer' from public.choose_customer_role()), 'unfinished signup can go back to Customer');
select id from public.choose_worker_role() \gset
select pg_temp.expect_denial('select public.save_worker_registration(''New worker'', ''+94771234567'', ''Colombo'', 1000, ''Trade work'', ''{}'')', '22023');
select pg_temp.check_result((select onboarding_completed from public.save_worker_registration(
  profile_name => 'New worker', profile_phone => '+94771234567', work_area => 'Colombo', hourly_rate => 1500,
  biography => 'Trade work', category_ids => :'categories', clerk_avatar => 'https://img.clerk.com/example')),
  'worker can submit onboarding with the app RPC arguments');
select public.get_my_worker_profile()->>'id' as worker_id \gset
select pg_temp.check_result(public.get_my_worker_profile()->>'verification' = 'pending' and
  jsonb_array_length(public.get_my_worker_profile()->'category_ids') = 2, 'worker profile and both categories persist and metadata does not grant verification');
select pg_temp.check_result((select count(*) from public.worker_directory where id = :'worker_id') = 0, 'pending worker is hidden from public directory');
select pg_temp.check_result(not baas_private.owns_approved_worker(:'worker_id'), 'pending worker lacks existing booking permissions');
select pg_temp.expect_denial(format('select baas_private.review_worker_registration(%L,true)', :'worker_id'));
select pg_temp.expect_denial('update public.workers set is_verified=true, approved_at=now()');
select pg_temp.expect_denial('select public.choose_customer_role()');
select public.save_worker_registration('New worker', '+94771234567', 'Galle', 1800, 'Updated description', :'categories');
select pg_temp.check_result(public.get_my_worker_profile()->>'id' = :'worker_id' and public.get_my_worker_profile()->>'location_area' = 'Galle'
  and public.get_my_worker_profile()->>'verification' = 'pending', 'pending edit preserves one worker and stays pending');

select pg_temp.login('user_RegistrationCustomer');
select public.get_or_create_profile();
select public.choose_customer_role();
select id as customer_id from public.get_or_create_profile() \gset
select pg_temp.check_result((select role = 'customer' and onboarding_completed from public.save_customer_profile(
  'Customer account', '+94772345678', 'Test customer address')), 'customer signup pathway still completes');
select pg_temp.check_result(public.get_my_worker_profile() is null, 'switching accounts hides the first profile');
select pg_temp.expect_denial(format('select public.create_direct_booking(gen_random_uuid(),%L,%L,%L,%L,null,''{}'')',
  :'worker_id', 'Repair', 'Galle', 'Test customer address'));

select pg_temp.login('user_DeclinedWorker');
select public.get_or_create_profile();
select public.choose_worker_role();
select public.save_worker_registration('Declined applicant', '+94776543210', 'Kandy', 2000, 'Work description', :'categories');
select public.get_my_worker_profile()->>'id' as declined_id \gset
reset role;

select pg_temp.check_result((select phone is null from public.workers where id = :'worker_id'),
  'new worker phone is stored only in the private profile');
select baas_private.review_worker_registration(:'worker_id', true);
select baas_private.review_worker_registration(:'declined_id', false);
set local role authenticated;
select pg_temp.login('user_DeclinedWorker');
select pg_temp.check_result(public.get_my_worker_profile()->>'verification' = 'rejected' and not baas_private.owns_approved_worker(:'declined_id'),
  'trusted rejection is visible and keeps access closed');
select public.save_worker_registration('Declined applicant', '+94776543210', 'Kandy', 1950, 'Updated work description', :'categories');
select pg_temp.check_result(public.get_my_worker_profile()->>'verification' = 'rejected', 'editing cannot reset rejection');

select pg_temp.login('user_RegistrationCustomer');
select pg_temp.check_result((select count(*) from public.worker_directory where id = :'worker_id') = 1, 'approved worker appears in directory');
select public.create_direct_booking(request_id => gen_random_uuid(), target_worker => :'worker_id', brief => 'Repair',
  approximate_area => 'Galle', exact_address => 'Test customer address', appointment => null, issue_photos => '{}') as booking \gset
select pg_temp.check_result((select id from public.jobs where is_direct_request and customer_id = :'customer_id'
  and worker_id = :'worker_id' and status = 'discussing' order by updated_at desc, id desc limit 1) = :'booking',
  'customer chat lookup finds the persisted request for this worker');
select pg_temp.login('user_NewWorker');
select pg_temp.check_result((select role = 'worker' and role_selected and onboarding_completed from public.get_or_create_profile())
  and public.get_my_worker_profile()->>'verification' = 'approved' and public.get_my_worker_profile()->>'location_area' = 'Galle',
  'fresh claims hydrate completed onboarding and verification');
select public.act_on_direct_booking(:'booking', gen_random_uuid(), 'accept_request');
select pg_temp.check_result(public.get_direct_booking(:'booking')->'job'->>'worker_accepted_at' is not null, 'approved worker can accept requests');
select public.act_on_direct_booking(booking => :'booking', mutation_id => gen_random_uuid(), action => 'send_message',
  payload => '{"content":"I can inspect the repair tomorrow."}') as worker_message \gset
select public.act_on_direct_booking(booking => :'booking', mutation_id => gen_random_uuid(), action => 'submit_quotation',
  payload => '{"total_lkr":2400,"work_description":"Inspect and repair","duration_minutes":90}') as worker_quote \gset

-- The same enrolled customer's existing booking and completed customer setup survive both switches.
select pg_temp.login('user_RegistrationCustomer');
select pg_temp.check_result((select id = :'customer_id' and role = 'customer' and onboarding_completed
  from public.get_or_create_profile()), 'existing customer still hydrates normally before enrolling');
select pg_temp.check_result((select id = :'customer_id' and role = 'worker' and role_selected and not onboarding_completed
  and customer_onboarding_retained and home_address = 'Test customer address' from public.choose_worker_role()),
  'existing customer starts worker onboarding on the same profile');
select pg_temp.check_result(public.get_direct_booking(:'booking')->'job'->>'customer_id' = :'customer_id',
  'existing booking continues referencing the same owner');
select pg_temp.check_result((select not onboarding_completed from public.choose_worker_role()), 'retry preserves incomplete worker onboarding');
select pg_temp.check_result((select id = :'customer_id' and role = 'customer' and onboarding_completed
  from public.choose_customer_role()), 'return before finishing restores completed customer onboarding');
select public.choose_worker_role();
select public.save_worker_registration('Customer account', '+94772345678', 'Galle', 1200, 'New trade', :'categories');
select public.get_my_worker_profile()->>'id' as converted_worker \gset
select pg_temp.check_result(public.get_my_worker_profile()->>'verification' = 'pending' and
  not baas_private.owns_approved_worker(:'converted_worker') and
  (select count(*) from public.worker_directory where id = :'converted_worker') = 0, 'existing customer also starts as a pending worker');
select pg_temp.expect_denial(format('select baas_private.review_worker_registration(%L,true)', :'converted_worker'));
select pg_temp.expect_denial('update public.profiles set customer_onboarding_retained=true, worker_onboarding_retained=true');
select pg_temp.login('user_DeclinedWorker');
select pg_temp.check_result(public.get_direct_booking(:'booking') is null, 'switching sessions hides the prior account booking');
select pg_temp.expect_denial('select public.choose_customer_role()');
select pg_temp.login('user_RegistrationCustomer');
select pg_temp.check_result((select id = :'customer_id' and role = 'worker' and onboarding_completed
  from public.get_or_create_profile()), 'fresh session restores the enrolled worker profile');
select pg_temp.check_result((select id = :'customer_id' and role = 'customer' and onboarding_completed
  from public.choose_customer_role()), 'switching back restores the same customer');
select pg_temp.check_result((select body from public.messages where job_id = :'booking' and id = :'worker_message'
  and sender_role = 'worker') = 'I can inspect the repair tomorrow.', 'the customer still sees the persisted worker message after switching back');
select pg_temp.check_result(public.get_direct_booking(booking => :'booking')->'quotations'->0->>'id' = :'worker_quote',
  'the persisted worker quotation appears in the booking response');
select public.act_on_direct_booking(booking => :'booking', mutation_id => gen_random_uuid(), action => 'accept_quotation',
  payload => jsonb_build_object('quotation_id', :'worker_quote'::uuid));
select pg_temp.check_result(public.get_direct_booking(booking => :'booking')->'job'->>'status' = 'awaiting_deposit',
  'the restored customer can accept the persisted quotation');
select public.act_on_direct_booking(:'booking', gen_random_uuid(), 'send_message', '{"content":"Customer booking still works."}');
select pg_temp.check_result((select id = :'customer_id' and onboarding_completed from public.choose_worker_role()),
  'return to worker keeps prior onboarding');
select pg_temp.check_result(public.get_my_worker_profile()->>'id' = :'converted_worker', 'return to worker keeps listing identity');
select pg_temp.check_result(public.get_my_worker_profile()->>'verification' = 'pending', 'switching roles never grants verification');

reset role;
set local role anon;
select pg_temp.expect_denial('select public.choose_worker_role()');
select pg_temp.expect_denial('select public.choose_customer_role()');

rollback;
