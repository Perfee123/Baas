begin;

create schema baas_private;
revoke all on schema baas_private from public, anon, authenticated;
grant usage on schema baas_private to authenticated;

create table baas_private.clerk_issuers (
  issuer text primary key check (issuer ~ '^https://[^/]+$'),
  provisioning_enabled boolean not null default false
);

create table baas_private.profile_identities (
  issuer text not null references baas_private.clerk_issuers (issuer),
  subject text not null check (subject ~ '^user_[A-Za-z0-9]+$'),
  profile_id uuid not null unique references public.profiles (id) on delete restrict,
  link_source text not null check (link_source in ('provisioned', 'verified_backfill')),
  linked_at timestamptz not null default now(),
  primary key (issuer, subject)
);

alter table baas_private.clerk_issuers enable row level security;
alter table baas_private.profile_identities enable row level security;
revoke all on baas_private.clerk_issuers, baas_private.profile_identities from public, anon, authenticated;

commit;
