# බාස් (Baas) Admin Command Workstation

Standalone, hostable Operations, Live Chats & Trust Workstation for **Baas**, powered by Express + Supabase `service_role` + optional Clerk email backfill.

## Features

- **Command Center Overview**: Live SLST clock, booking lifecycle pipeline bar, active dispatch ("Who's In Charge") summary, recent conversations feed, and pending KYC queue.
- **Live Chats & Comms Workstation (3-Pane)**:
  - Browse and search all job conversations by customer Gmail, worker Gmail, name, job title, area, or message text.
  - Inspect full chronological chat transcripts, shared issue photos, attachments, read receipts, quotations, payment transactions, and booking audit events.
  - Send official `[Admin Notice]` system messages directly into any conversation thread and update booking statuses inline.
- **Who's In Charge & Duty Roster**:
  - View all platform Admin accounts and active specialists in charge of ongoing bookings with one-click copyable **Gmails/Emails**, phone numbers, and direct links to chat threads or worker KYC dossiers.
- **Workers & KYC Verification**:
  - Filter by `Pending`, `Approved`, `Rejected`, or `All`; search by name, Gmail, phone, NIC, city, or trade.
  - Full inspection dossier with private NIC Front/Back photos, residential address, service cities, working hours, portfolio items, assigned bookings, profile editing, feedback requests, and Approve/Decline controls.
- **Bookings, Users, Payments, Categories & Reviews**:
  - Enriched tables with customer & worker Gmails, CSV exports, role/onboarding editor, simulated escrow payment ledger, service category rate editor, and review moderation.
- **Workstation UX**:
  - Global **Command Palette (`Ctrl+K` / `Cmd+K`)** to jump anywhere or search Gmails/workers/chats instantly.
  - **Daylight Mesh** and **Midnight Ops** themes with atmospheric layered backgrounds and optional 30-second live auto-sync.

## Local Setup

1. Apply the SQL migrations in `../supabase/migrations/` (including `20261204190000_admin_panel_rpcs.sql`, `20261204192000_admin_full_management.sql`, `20261207130000_worker_admin_review_notes.sql`, and `20261207180000_admin_workstation_rpcs.sql`) to your Supabase project. *(Note: `server.mjs` also includes direct-query fallbacks if the latest RPC migration hasn't been applied yet.)*
2. Configure environment variables:
   ```bash
   cd admin
   cp .env.example .env
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, and optionally `CLERK_SECRET_KEY`.
3. Install dependencies and start:
   ```bash
   npm install
   npm start
   ```
4. Open `http://localhost:4000`.

## Hosting Anywhere

- **Render / Railway / Fly.io**: Set root directory to `admin`, build command `npm install`, start command `npm start`, and add the `.env` variables in the dashboard.
- **Vercel**: Deploy the `admin/` directory (includes `vercel.json`) and set the environment variables in Vercel Project Settings.
