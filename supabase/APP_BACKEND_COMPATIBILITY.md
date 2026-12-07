# BAAS application backend compatibility

Read-only API checks for project `wtqiciatreddlwwjdgrk` on December 4, 2026 used the app's publishable key and synthetic arguments. The checks cover API visibility and anonymous access. They do not verify an authenticated production workflow or the migration ledger.

| App flow | Supabase dependency | Production API observation |
| --- | --- | --- |
| Clerk session profile hydration | `get_or_create_profile` | `401 / 42501`. The route exists and requires an authenticated session. A vended Clerk token still needs a mapped BAAS profile or authorized provisioning. |
| Customer role and profile | `choose_customer_role`, `save_customer_profile` | `401 / 42501`. Both routes require authentication. |
| Customer browsing and worker reviews | `service_categories`, `worker_directory`, `worker_directory_reviews` | `200` for each read probe. |
| Worker selection, registration and dashboard | `choose_worker_role`, `save_worker_registration`, `get_my_worker_profile` | `404 / PGRST202` for each signature. The worker registration migration defines these routes. Existing-customer enrollment and returning between completed roles also depend on the follow-up enrollment migration. |
| Direct hiring and booking details | `create_direct_booking`, `get_direct_booking`, `jobs.is_direct_request` | Both RPCs returned `404 / PGRST202`. The `jobs` column probe returned `400 / 42703`. The direct booking lifecycle migration defines them. |
| Booking messages, acceptance and quotations | `messages`, `act_on_direct_booking` | `messages` denied anonymous access with `401 / 42501`. The action RPC returned `404 / PGRST202`. The lifecycle migration uses that RPC for messages and transitions, and `get_direct_booking` for quotation and event reads. |
| Issue photo upload and viewing | Private Storage bucket `direct-request-photos` | The anonymous metadata probe returned `NoSuchBucket`. Authenticated bucket access was not verified. The lifecycle migration creates the private bucket and its access policies. |

`PGRST202` indicates a missing signature in the API schema cache. Privileged production access is needed to distinguish unapplied migrations from schema drift. The applicable migration files are `20261204113052_direct_booking_lifecycle.sql`, `20261204121211_worker_registration.sql`, and `20261204122508_existing_customer_worker_enrollment.sql`. The [preflight](preflight_worker_registration.sql) inspects the required schema and ledger.

## Navigation and persistence

- Clerk sign-in, signup and verification lead to a server-resolved profile. Customers continue through role selection and profile setup to their tabs. Returning customers keep their account-scoped preferences and existing customer screens.
- Worker enrollment waits for the saved server role before continuing. Worker Home repairs a missing application through the normal registration form. Jobs, bookings and chats remain approval-gated, and a missing worker RPC shows an explicit status message with a retry action.
- Worker profile, reviews and portfolio Chat buttons find the customer's latest active request for that worker. With no active request, the customer can start one from the hiring form. The form checks booking availability before creating a request or uploading issue photos. Existing demo conversations remain accessible in customer Chats and do not represent new persisted requests.
- Direct booking and messaging screens verify server responses before showing a successful action. A missing API dependency stops background polling until an explicit refresh or screen refocus. Legacy customer checkout and gig screens retain their existing behavior.

The [registration tests](tests/worker_registration.sql) cover pending status, approval access and role restoration. The [booking tests](tests/phase_2_direct_bookings.sql) cover authorization, persisted messages, quotations and status transitions in a database with the feature migrations applied. Authenticated production flow verification still requires deployed functionality and appropriate test sessions.
