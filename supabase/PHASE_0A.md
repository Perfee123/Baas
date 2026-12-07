# Phase 0A production release runbook

The two December 2 baseline migrations must already be present. These five
files replace the unpublished combined Phase 0A draft. If any target
migration ledger already contains that draft, stop and reconcile the ledger
and actual schema before assigning or applying any version. Review the live
schema using [the read-only inventory](preflight_phase_0a.sql).

| Order | SQL | Approval and verification |
|---|---|---|
| 1 | 20261204000001_directory_views.sql | Approve additive DDL. Smoke-test legacy directory reads and both new views. Release a customer build that uses the views while keeping its existing authentication. |
| 2 | 20261204000002_clerk_identity_schema.sql | Approve additive DDL. Separately approve the production Clerk issuer and database registration. Keep provisioning disabled. |
| 3 | 20261204000003_prepare_verified_identity_backfill.sql | Approve repairing missing actor profiles from their existing Auth UUIDs. The migration creates no Clerk links and keeps legacy FKs. Use [the verified-link procedure](verified_identity_backfill.sql) only with an owner-approved manifest, then run [reconciliation](reconcile_phase_0a.sql). |
| 4 | 20261204000004_clerk_resolver_and_private_access.sql | Approve the authentication window, FK changes, private policies and Storage changes. Legacy raw directory reads remain available. Confirm known customer mappings, deployed token forwarding, and cross-account restrictions with real sessions. Keep provisioning closed until these checks and a separate owner approval. |
| 5 | 20261204000005_legacy_directory_cutover.sql | Approve separately after every supported build uses both new views. On the same SQL runner connection explicitly set the cutover flag before executing the file. Confirm raw reads are denied and view reads still work. |

After each release, while provisioning is closed, run the matching validation
before advancing (replace N with the release number):

    psql -X -v ON_ERROR_STOP=1 -v release=N -f supabase/tests/phase_0a_release_validation.sql

For release 5 only, the approved runner sets
`SET baas.phase0a_directory_cutover = 'approved';` in the same session before
loading the file. This guard is a deployment safeguard. Database privileges
and the human approval record remain the authorization controls. Use a
per-release migration runner and record the applied migration version in the
project ledger through the team's approved workflow. An unscoped push of all
pending migrations is unsuitable for this rollout.

## Preparation checklist

- Verify the exact production Clerk issuer against the shipped app and
  Supabase's third-party provider entry. Never infer identity from matching
  email addresses. Register only a verified issuer with provisioning closed.
- Review live migration history, client versions and consumers of legacy
  Supabase Auth UUID policies, table and column grants, views, Storage
  policies, and Realtime publications. The shipped customer app uses Clerk
  for avatars and formerly used raw worker and review reads. Release 4 still
  changes legacy database authorization, so separately assess external
  clients that write worker profiles, reviews, or avatar objects.
- Capture an approved database backup or PITR recovery point, migration
  ledger, baseline counts, and record relationships. Back up Storage objects
  separately. Rehearse recovery offline and record the acceptable downtime
  and data-loss window.
- Compare manifest totals and unresolved profiles after release 3. Reconcile
  known Clerk subjects with authoritative evidence. Keep unresolved profiles,
  workers and bookings in place. Never grant worker approval from the legacy
  directory verification flag alone.
- Test with real existing and new customer sessions and approved and
  unapproved worker sessions when separately authorized. The complete
  [SQL authorization suite](tests/phase_0a.sql) uses test JWT claims and is for
  disposable local databases. Production tests require approval for their
  fixtures and any provisioning action.

## Customer write and conversation compatibility

The current customer booking, chat, quote response, cancellation and review
screens mutate AsyncStorage-backed demo state. The only existing writes to
Supabase from app code are the customer profile RPCs. Release 4 provides
authenticated replacements for future persisted callers: create and
reschedule a request, transition or cancel it, send a message, issue and
respond to an approval, review completed work, and edit an approved worker's
public bio, area and availability. Existing demo screens are not switched
to persisted jobs in this release. In particular, the old mock checkout
must not be used to transition a persisted job.

New requests expose the explicitly shared brief, approximate area and
conversation messages to the assigned approved worker before acceptance.
The exact address, legacy photo references and legacy message content remain
behind the existing private-details boundary. The `job-attachments` bucket
uses `issue/<job-uuid>/<filename>` for deliberately shared issue media.
Use authenticated downloads or short-lived signed URLs. Legacy
`<job-uuid>/<filename>` paths retain the private-details boundary. An
existing private bucket is preserved; an existing public bucket blocks
Release 4 until it is reviewed. The current onboarding UI uploads avatars
to Clerk. Supabase avatar uploads use `<mapped-profile-uuid>/<filename>`.

Before Release 4, reconcile the existing directory UUIDs against verified
owner mappings and prepare a separately approved directory activation batch
for the same deployment window. Verify the user's worker role and onboarding,
set the approved ownership and approval timestamp explicitly, and verify
the public listing after each batch. Records awaiting review remain stored
and are omitted from the new directory view. Legacy reads retain their
existing visibility until Release 5. Delay the rollout if the change would
remove required directory listings before the reconciliation is complete.

## Rollback

Each numbered release uses one transaction. If it fails before commit, stop
and investigate without advancing the ledger.

- **1 and 2:** Keep the additive objects and the existing customer release,
  with provisioning closed. This also preserves any clients already reading
  the views.
- **3:** Stop linking if a mismatch is found and retain the profiles, verified
  links and booking relationships. Escalate disputed links to the owner for
  audited correction. Keep provisioning closed.
- **4:** Stop rollout and close provisioning. Keep legacy directory reads
  and use the compatible customer release while correcting access forward.
  Reinstating the old Auth foreign keys requires proving every affected UUID
  can satisfy them, including any accounts created after cutover. Treat
  reversing private grants, triggers or policies as a separate reviewed change.
- **5:** Roll back to an app release that reads both views. Restoring the old
  raw read policies and grants would expose legacy private columns and
  requires explicit owner approval. Database restoration is the last resort
  and requires approval, recovery-point review, and reconciliation of later
  writes and Storage objects.

Production SQL access, backups and exports, each DDL batch, hosted provider
changes, account mappings or provisioning, the legacy read revocation, and
rollback actions that widen access or restore data all require owner approval.
