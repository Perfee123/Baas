# Worker registration production deployment

**Status for review.** This plan covers the two worker registration migrations on `feature/worker-section`. Confirm the hosted schema and migration ledger before scheduling the release.

## Migration order and dependencies

| Order | File | Dependency and effect |
| --- | --- | --- |
| 1 | [20261204121211_worker_registration.sql](migrations/20261204121211_worker_registration.sql) | Requires the core schema and Phase 0A release 4, `20261204000004_clerk_resolver_and_private_access.sql`, with its preceding baseline, directory and identity releases. Uses the Clerk resolver, worker approval fields, `workers.user_id` profile foreign key, and restricted client grants. Adds private secondary categories, worker rejection state, client RPCs for worker signup, and a private operator review function. |
| 2 | [20261204122508_existing_customer_worker_enrollment.sql](migrations/20261204122508_existing_customer_worker_enrollment.sql) | Requires the first migration and its public wrappers. Adds two onboarding-retention flags, replaces the private role function bodies, and requests a PostgREST schema cache reload. |

Phase 2 `20261204113052_direct_booking_lifecycle.sql` is an application prerequisite for the worker request workflow. These two SQL files can compile without Phase 2. For this release, verify the Phase 2 booking RPCs, participant policies and private storage before enabling worker registration. Phase 0A release 5, `20261204000005_legacy_directory_cutover.sql`, has its own approval and is independent of these two files. Use the [Phase 0A runbook](PHASE_0A.md) for any missing Phase 0A release.

## Read-only preflight and ledger review

1. Confirm the target project in the dashboard. Run [preflight_worker_registration.sql](preflight_worker_registration.sql) in SQL Editor. Save the results and notices. The script inspects the ledger, relevant schema, function definitions, effective permissions, RLS, triggers and approval markers.
2. Match the hosted ledger to the table above and the Phase 0A runbook. Look for a previously applied combined Phase 0A draft, an alternative worker migration version, or existing role RPC overloads. The local files have unique version prefixes. Both files intentionally replace `baas_private.choose_customer_role()`. Migration 2 intentionally replaces the private worker selector from migration 1. A local file listing or an API cache response cannot establish whether a migration was recorded.
3. For each planned version, compare the ledger with the actual columns, tables, functions and grants. Run a version only when it is absent and its new objects are absent. An applied version with missing objects, or existing objects without the expected ledger entry, requires reconciliation and review first. Where migration SQL was recorded, compare it privately with the approved files.
4. Inspect `current_profile_id()` for issuer and subject mapping and check that `workers.user_id`, `jobs.customer_id` and `messages.sender_id` reference the expected UUIDs. Confirm both API roles lack direct writes to profiles, workers, jobs and identity tables. Check that the directory uses both approval markers and a completed Worker profile. Review any divergent trigger, grant or function that can write those records.
5. Review any customer-owned worker row carrying a verification marker. A first-time enrollee can reuse a worker row linked to the same profile and retain its existing approval. Confirm the approval was explicitly authorized for that profile before proceeding. Also reconcile owners with multiple worker rows and booking owners without a verified Clerk link. The migrations neither backfill links nor repair these records.
6. Confirm the enrolled production Clerk issuer and provisioning state against the approved release settings. Existing mapped accounts can enroll under their existing UUID. Signup for a new Clerk subject requires approved provisioning. Check that the app release uses the public RPC wrappers and the verified directory.

## Backup checklist

- Record the project, pre-change backup or PITR timestamp, restore procedure, expected recovery time, and acceptable data-loss window. Verify that the restore point is available under the project plan and rehearse on an isolated environment. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
- Preserve the migration ledger, preflight results, exact migration files, prior function definitions, RLS and grants, and operator approvals. Keep secure copies of `profiles`, Clerk identity mappings, workers, service categories, jobs, messages, quotes and booking events under the team's backup policy.
- Record the profile UUID and an existing booking UUID for a controlled customer. Run the sample query in the verification file separately before the release and capture its three booleans for comparison. Keep the sample identifiers with the restricted release records.
- Back up applicable Storage object contents separately, including existing job attachments and direct-request photos. The database backup carries object metadata. Clerk-hosted avatars and Clerk configuration need their own recovery records where applicable. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)

## SQL Editor execution after approval

1. Run the preflight and capture the backup evidence. Resolve any prerequisite or ledger discrepancy before running migration SQL. If Phase 2 is missing, review its release independently before proceeding with this rollout.
2. If migration `20261204121211` is pending, paste the complete worker registration file into a fresh query and run it once, including its own `BEGIN` and `COMMIT`. Verify `workers.rejected_at`, `baas_private.worker_additional_categories`, the three worker RPCs, and their grants from preflight. Customer-to-worker enrollment for already-onboarded customers is available after step 3.
3. If migration `20261204122508` is pending, paste the complete enrollment file into a separate fresh query and run it once, including its transaction and schema cache notification. Verify both retention columns and the replaced function definitions. If the SQL Editor result is ambiguous, inspect the schema to determine whether the transaction committed before retrying.
4. Reconcile both applied versions in the project migration ledger through the separately approved release workflow. SQL Editor execution bypasses Supabase CLI migration history. Use the team's approved ledger reconciliation process only after comparing the committed schema with the files. Verify both entries with the read-only check before another migration runner uses that ledger. [Supabase deployment documentation](https://supabase.com/docs/guides/deployment/database-migrations)
5. Run [verify_worker_registration.sql](verify_worker_registration.sql). Expect both ledger rows, all privilege checks true, valid rejection constraints, zero ineligible directory entries, and zero missing booking owners or assigned workers. Re-run the controlled customer sample and compare the results with the backup baseline.

## Authenticated verification

- Rehearse the full signup, enrollment, rejection and approval scenarios against staging using actual Clerk sessions. The [worker registration authorization suite](tests/worker_registration.sql), [Phase 0A suite](tests/phase_0a.sql), and [Phase 2 suite](tests/phase_2_direct_bookings.sql) use disposable fixtures and exercise writes. Run them only in an isolated environment.
- In production, use separately approved existing test sessions for read-only checks. Confirm the mapped customer still sees their booking. Compare its booking UUID and owner UUID across the release. Check that a pending worker can read their own verification status and that an unrelated account cannot read the sample booking. Use authenticated reads of `get_my_worker_profile` and `get_direct_booking` for these checks.
- In staging, verify an existing customer becomes a pending worker on the same UUID, then switches back from Worker Profile and can use their existing bookings. Jobs retain their owner throughout. Customer actions are available in Customer mode, and worker actions require Worker mode and approval. Verify that direct profile or approval writes and the private review function are denied to both signed-in and anonymous clients. Anonymous access to the worker directory should show only eligible approved listings.

## Rollback considerations

- Each file runs in its own transaction. On failure before `COMMIT`, confirm the rollback and leave that version unrecorded. If the first file committed and the second failed, stop at the first file's verified state and correct the second before enabling existing-customer enrollment.
- After either commit, prefer holding or reverting the app release and correcting the database forward. Keep new worker rows, category choices, rejection records and onboarding-retention flags available for reconciliation. Before any deliberate reversal, inventory profiles that changed roles and workers that received approvals or bookings during the release window.
- Restore only through the approved recovery procedure if a forward fix cannot preserve data. A database-wide restore can roll back later customer activity, including bookings and conversations. Reconcile subsequent writes, migration history, Clerk links and Storage objects before resuming traffic.

## Worker NIC verification

- [Worker NIC migration](migrations/20261204191328_worker_nic_verification.sql) depends on the worker registration RPC and the Phase 0A identity resolver. Coordinate the migration and app release because older app builds cannot upload the evidence now required to complete new worker onboarding. Existing completed worker profiles remain editable.
- In staging, use synthetic images to verify two uploads, retry after one upload, and registration through a Clerk-backed worker session. The applicant receives only upload status. Authorized reviewers can find the images in the private `worker-nic` Supabase Storage bucket at `<profile UUID>/front.jpg` and `<profile UUID>/back.jpg`, using the worker row’s `user_id`. Avoid public URLs and keep any retained files in restricted storage.
- Approval follows the existing trusted review process. Manage removal through authorized Supabase Storage operations so file contents and metadata are removed together. Include this bucket in the separate Storage recovery procedure.
