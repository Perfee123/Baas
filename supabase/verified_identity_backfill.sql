-- Owner-run procedure for release 3. Use a reviewed copy with an approved
-- manifest inserted at the marked location. Never commit the populated copy.
begin;

create temp table verified_links (
  issuer text not null,
  subject text not null,
  profile_id uuid not null unique,
  evidence_reference text not null check (length(trim(evidence_reference)) > 0),
  primary key (issuer, subject)
) on commit drop;

-- Insert approved (issuer, subject, profile_id, evidence_reference) rows here.
-- Evidence must establish account ownership independently of email equality.

lock table baas_private.profile_identities in share row exclusive mode;
lock table baas_private.clerk_issuers in share mode;

do $$
begin
  if not exists (select 1 from verified_links) then
    raise exception 'Load the owner-approved identity manifest first';
  end if;
  if exists (
    select 1 from verified_links v
    left join baas_private.clerk_issuers i using (issuer)
    left join public.profiles p on p.id = v.profile_id
    where i.issuer is null or i.provisioning_enabled or p.id is null
  ) then
    raise exception 'Confirm issuer, keep provisioning closed, and verify each profile UUID';
  end if;
  if exists (
    select 1 from verified_links v
    join baas_private.profile_identities i on
      (i.issuer, i.subject) = (v.issuer, v.subject) or i.profile_id = v.profile_id
    where (i.issuer, i.subject, i.profile_id) <> (v.issuer, v.subject, v.profile_id)
  ) then
    raise exception 'Conflicting mapping requires owner review';
  end if;
end;
$$;

insert into baas_private.profile_identities (issuer, subject, profile_id, link_source)
select issuer, subject, profile_id, 'verified_backfill' from verified_links
on conflict (issuer, subject) do nothing;

select count(*) as verified_manifest_links
from verified_links join baas_private.profile_identities using (issuer, subject, profile_id);

commit;
