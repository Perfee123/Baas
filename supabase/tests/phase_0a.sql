-- Run after the repo migrations as the database owner in a disposable environment.
-- JWT claims here simulate PostgREST's verified request context.
begin;

create function pg_temp.check_result(ok boolean, description text) returns void
language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', description; end if;
end;
$$;

create function pg_temp.expect_denied(command text) returns void
language plpgsql as $$
begin
  execute command;
  raise exception 'Expected access denial: %', command;
exception when insufficient_privilege then null;
end;
$$;

insert into baas_private.clerk_issuers (issuer)
values ('https://baas-phase0a.example.invalid');

insert into public.profiles (id, email, role, role_selected, onboarding_completed) values
  ('81000000-0000-0000-0000-000000000001', 'customer-a@example.invalid', 'customer', true, true),
  ('81000000-0000-0000-0000-000000000003', null, 'worker', true, true),
  ('81000000-0000-0000-0000-000000000004', null, 'worker', true, true);
insert into baas_private.profile_identities (issuer, subject, profile_id, link_source) values
  ('https://baas-phase0a.example.invalid', 'user_CustomerA', '81000000-0000-0000-0000-000000000001', 'verified_backfill'),
  ('https://baas-phase0a.example.invalid', 'user_WorkerA', '81000000-0000-0000-0000-000000000003', 'verified_backfill'),
  ('https://baas-phase0a.example.invalid', 'user_WorkerB', '81000000-0000-0000-0000-000000000004', 'verified_backfill');

set local role authenticated;
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerA","role":"authenticated"}', true);
select pg_temp.check_result(
  (select id from public.get_or_create_profile()) = '81000000-0000-0000-0000-000000000001',
  'known account retains its UUID even before provisioning opens'
);
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerB","role":"authenticated","email":"customer-a@example.invalid","unsafe_metadata":{"role":"admin"}}', true);
select pg_temp.expect_denied('select public.get_or_create_profile()');
reset role;

update baas_private.clerk_issuers set provisioning_enabled = true where issuer = 'https://baas-phase0a.example.invalid';
set local role authenticated;
select set_config('request.jwt.claims', '{"iss":"https://unrecognized.example.invalid","sub":"user_CustomerA","role":"authenticated"}', true);
select pg_temp.expect_denied('select public.get_or_create_profile()');
select pg_temp.check_result((select count(*) from public.profiles) = 0, 'wrong issuer cannot resolve a known subject');
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerB","role":"authenticated","email":"customer-a@example.invalid","unsafe_metadata":{"role":"admin"}}', true);
select public.get_or_create_profile();
select pg_temp.check_result(
  (select id <> '81000000-0000-0000-0000-000000000001' and role = 'customer'
       and not role_selected and not onboarding_completed from public.get_or_create_profile())
  and (select count(*) from public.profiles) = 1,
  'same email and client metadata do not link or promote another account'
);
select public.choose_customer_role();
select public.save_customer_profile('Customer B', '+94771234567', 'Private address B');
select pg_temp.check_result((select onboarding_completed from public.profiles), 'customer completes onboarding');
select pg_temp.expect_denied($sql$update public.profiles set role = 'admin'$sql$);
select pg_temp.expect_denied($sql$update public.profiles set onboarding_completed = false$sql$);
select pg_temp.expect_denied('select * from baas_private.profile_identities');
select pg_temp.expect_denied('delete from baas_private.profile_identities');
reset role;
select pg_temp.check_result((select count(*) from baas_private.profile_identities
  where issuer = 'https://baas-phase0a.example.invalid' and subject = 'user_CustomerB') = 1, 'provisioning is idempotent');

insert into public.service_categories (id, slug, name, base_hourly_rate_lkr)
values ('82000000-0000-0000-0000-000000000001', 'phase0a-test-trade', 'Test trade', 100);
insert into public.workers (id, user_id, full_name, category_id, hourly_rate_lkr, location_area, phone, bio, is_verified, approved_at) values
  ('83000000-0000-0000-0000-000000000003', '81000000-0000-0000-0000-000000000003', 'Worker A', '82000000-0000-0000-0000-000000000001', 100, 'Area A', '+94771111111', 'Public worker A', true, now()),
  ('83000000-0000-0000-0000-000000000004', '81000000-0000-0000-0000-000000000004', 'Worker B', '82000000-0000-0000-0000-000000000001', 100, 'Area B', '+94772222222', 'Public worker B', true, now());
insert into public.workers (id, full_name, category_id, hourly_rate_lkr, location_area, bio)
values ('83000000-0000-0000-0000-000000000005', 'New worker', '82000000-0000-0000-0000-000000000001', 100, 'Area A', 'Pending');
select pg_temp.check_result((select not is_verified and approved_at is null from public.workers
  where id = '83000000-0000-0000-0000-000000000005'), 'new workers are unverified');

insert into public.jobs (id, customer_id, worker_id, category_id, title, description, address, hourly_rate_lkr, status)
values ('84000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000001', 'Job A', 'Private', 'Private address A', 100, 'completed');
insert into public.jobs (id, customer_id, worker_id, category_id, title, description, address, hourly_rate_lkr, status)
select '84000000-0000-0000-0000-000000000002', profile_id, '83000000-0000-0000-0000-000000000004', '82000000-0000-0000-0000-000000000001', 'Job B', 'Private', 'Private address B', 100, 'open'
from baas_private.profile_identities where issuer = 'https://baas-phase0a.example.invalid' and subject = 'user_CustomerB';
insert into public.messages (job_id, sender_id, sender_role, body)
values ('84000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'customer', 'Private message');
insert into storage.objects (bucket_id, name) values
  ('job-attachments', '84000000-0000-0000-0000-000000000001/private.png'),
  ('job-attachments', '84000000-0000-0000-0000-000000000002/private.png'),
  ('job-attachments', 'not-a-uuid/private.png');

-- Even a second permissive Storage policy must not expose this bucket.
create policy phase0a_test_broad_policy on storage.objects for all to public using (true) with check (true);

set local role authenticated;
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerA","role":"authenticated"}', true);
select public.create_customer_job('83000000-0000-0000-0000-000000000003',
  'Leaking pipe under the sink', 'Street address reserved for accepted worker', 'Colombo', now() + interval '1 day') as conversation_job \gset
select set_config('baas.test.conversation_job', :'conversation_job', true);
insert into storage.objects (bucket_id, name)
values ('job-attachments', 'issue/' || :'conversation_job' || '/leak.jpg');
select public.send_job_message(:'conversation_job', 'Here is the leak', 'issue/' || :'conversation_job' || '/leak.jpg');
select public.submit_job_review('84000000-0000-0000-0000-000000000001',5,'Good work');
select pg_temp.expect_denied(format('select public.submit_job_review(%L,5,%L)', :'conversation_job','Too early'));
select pg_temp.check_result((select address from public.get_job_private_details('84000000-0000-0000-0000-000000000001')) = 'Private address A', 'customer A reads own details');
select pg_temp.check_result((select count(*) from public.jobs where id = '84000000-0000-0000-0000-000000000002') = 0, 'customer A cannot see customer B job');
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerB","role":"authenticated"}', true);
select pg_temp.check_result((select count(*) from public.get_job_private_details('84000000-0000-0000-0000-000000000002')) = 1, 'customer B reads own details');
select pg_temp.check_result((select count(*) from public.messages where job_id = '84000000-0000-0000-0000-000000000001') = 0, 'customer B cannot see customer A messages');
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_WorkerA","role":"authenticated"}', true);
select pg_temp.check_result((select issue_description from public.jobs where id=:'conversation_job') =
  'Leaking pipe under the sink', 'assigned worker sees pre-acceptance issue brief');
select pg_temp.check_result((select count(*) from public.get_job_private_details(:'conversation_job'))=0,
  'assigned worker cannot see exact address before acceptance');
select pg_temp.check_result((select count(*) from public.messages where job_id=:'conversation_job')=1,
  'worker reads initial message before acceptance');
select pg_temp.check_result((select count(*) from storage.objects where name='issue/' || :'conversation_job' || '/leak.jpg')=1,
  'assigned worker can see issue photo before acceptance');
select public.send_job_message(:'conversation_job','Can you shut off the water?');
select public.create_job_approval(:'conversation_job',100,0,1,'Inspect the leak') as conversation_approval \gset
select pg_temp.check_result((select count(*) from public.messages where job_id = '84000000-0000-0000-0000-000000000001') = 1, 'approved worker sees assigned messages');
select pg_temp.check_result((select count(id) from public.jobs where id = '84000000-0000-0000-0000-000000000002') = 0, 'worker A cannot see worker B job');
select pg_temp.check_result((select count(*) from storage.objects where bucket_id = 'job-attachments') = 2, 'approved worker sees only relevant attachments');
select pg_temp.expect_denied('update public.workers set approved_at = now(), is_verified = true');
select pg_temp.expect_denied('update public.workers set user_id = null');
select pg_temp.expect_denied('select stripe_payment_intent_id from public.jobs');
select pg_temp.expect_denied($sql$update public.jobs set payment_status = 'paid'$sql$);
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_WorkerB","role":"authenticated"}', true);
select pg_temp.check_result((select count(*) from public.job_approvals where id=:'conversation_approval')=0, 'unrelated worker cannot read approval');
select pg_temp.expect_denied(format('select public.send_job_message(%L,%L)', :'conversation_job','unrelated'));
select pg_temp.check_result((select count(id) from public.jobs where id = '84000000-0000-0000-0000-000000000002') = 1, 'worker B sees assigned summary');
select pg_temp.check_result((select count(*) from public.get_job_private_details('84000000-0000-0000-0000-000000000002')) = 0, 'worker B cannot see private details before acceptance');
select pg_temp.check_result((select count(*) from storage.objects where bucket_id = 'job-attachments') = 0, 'worker B cannot see attachments before acceptance or for another job');
select pg_temp.expect_denied($sql$insert into storage.objects (bucket_id, name) values ('job-attachments', '84000000-0000-0000-0000-000000000002/write.png')$sql$);
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerB","role":"authenticated"}', true);
select pg_temp.check_result((select count(*) from public.job_approvals where id=:'conversation_approval')=0,
  'unrelated customer cannot read approval');
select pg_temp.expect_denied(format('select public.respond_job_approval(%L,%L)', :'conversation_approval','approved'));
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_CustomerA","role":"authenticated"}', true);
select public.respond_job_approval(:'conversation_approval','approved');
select pg_temp.check_result((select count(*) from public.messages where job_id=:'conversation_job')=2,
  'customer receives worker reply');
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_WorkerA","role":"authenticated"}', true);
select public.change_job_state(:'conversation_job','accept');
select pg_temp.check_result((select address from public.get_job_private_details(:'conversation_job')) =
  'Street address reserved for accepted worker', 'address becomes visible after acceptance');
reset role;
update public.workers set approved_at = null where id = '83000000-0000-0000-0000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims', '{"iss":"https://baas-phase0a.example.invalid","sub":"user_WorkerB","role":"authenticated"}', true);
select pg_temp.check_result((select count(id) from public.jobs where id = '84000000-0000-0000-0000-000000000002') = 0, 'worker role and ownership alone do not grant access');
reset role;

set local role anon;
select set_config('request.jwt.claims', '', true);
select pg_temp.expect_denied('select public.get_or_create_profile()');
select pg_temp.expect_denied('select * from public.workers');
select pg_temp.expect_denied('select * from public.reviews');
select pg_temp.check_result((select count(*) from public.worker_directory where category_id = '82000000-0000-0000-0000-000000000001') = 1, 'only approved workers appear in the safe directory');
select pg_temp.check_result((select count(*) from public.worker_directory_reviews where worker_id = '83000000-0000-0000-0000-000000000003') = 1, 'public review projection works');
select pg_temp.check_result((select count(*) from storage.objects where bucket_id = 'job-attachments') = 0, 'signed-out access to private media denied');
reset role;

rollback;
