-- Owner-only, read-only reconciliation after release 3. Compare these
-- results with the preflight and the approved manifest outside the repository.
begin read only;
select p.id as unmapped_profile_id, p.role, p.onboarding_completed,
  exists (select 1 from public.jobs j where j.customer_id = p.id) as has_bookings,
  exists (select 1 from public.workers w where w.user_id = p.id) as has_worker_record,
  exists (select 1 from public.messages m where m.sender_id = p.id) as has_messages
from public.profiles p
where not exists (select 1 from baas_private.profile_identities i where i.profile_id = p.id)
order by p.id;

select issuer, link_source, count(*) as links
from baas_private.profile_identities group by issuer, link_source order by issuer, link_source;
rollback;
