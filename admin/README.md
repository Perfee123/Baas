# බාස් (Baas) Admin Panel

Standalone, hostable Operations & Worker Verification dashboard for **Baas**, powered by Express + Supabase `service_role` and designed to work with the database schema and `baas_private.review_worker_registration` workflow.

## Features

- **Overview Dashboard**: Live counts of pending/approved/rejected workers, customers, active & completed bookings, and quick pending review queue.
- **Worker Verification Queue**: Filter by `Pending`, `Approved`, `Rejected`, or `All`; search by name, phone, NIC, city, or trade.
- **Full Worker Inspection Drawer**:
  - Private admin-only fields (**NIC Number**, **Residential Home Address**, Email, Phone).
  - Public profile fields (Primary + Additional Trades, Hourly Rate in LKR, Work Places, Working Hours, Years of Experience, Bio, and Past Work Portfolio gallery).
  - One-click **Approve** or **Decline** (calls `public.admin_review_worker` -> `baas_private.review_worker_registration`, with safe fallback if the RPC migration hasn't been applied yet).
  - Toggle **Available / Paused** for verified workers.
- **Bookings & Jobs Monitor**: Inspect direct & public bookings, customer/worker details, exact job address, status, and latest LKR quotation.
- **Users & Categories**: Browse all registered `profiles` and `service_categories` with base LKR rates.

## Local Setup

1. Apply the SQL migrations in `../supabase/migrations/` (including `20261204190000_admin_panel_rpcs.sql`) to your Supabase project.
2. Configure environment variables:
   ```bash
   cd admin
   cp .env.example .env
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET`.
3. Install dependencies and start:
   ```bash
   npm install
   npm start
   ```
4. Open `http://localhost:4000`.

## Hosting Anywhere

- **Render / Railway / Fly.io**: Set root directory to `admin`, build command `npm install`, start command `npm start`, and add the `.env` variables in the dashboard.
- **Vercel**: Deploy the `admin/` directory (includes `vercel.json`) and set the environment variables in Vercel Project Settings.
