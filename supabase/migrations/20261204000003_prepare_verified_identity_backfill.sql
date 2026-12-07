begin;

-- Retain the UUID of any historical actor who lacks a profile. Leave legacy
-- profiles unlinked until the operator verifies their Clerk identity.
insert into public.profiles (id, email)
select a.id, a.email
from auth.users a
join (
  select user_id as id from public.workers where user_id is not null
  union
  select sender_id from public.messages
) actor on actor.id = a.id
on conflict (id) do nothing;

commit;
