# බාස් (Baas) — On-Demand Skilled Trades Marketplace

<p align="left">
  <strong>Trilingual (EN · සිංහල · தமிழ்) skilled trades marketplace for Sri Lanka</strong><br/>
  Connecting homeowners and businesses with verified local professionals — Electricians, Plumbers, Carpenters, Painters, Gardeners, Contractors, AC Technicians, and Cleaners.
</p>

![Expo SDK 53](https://img.shields.io/badge/Expo-~53.0-000020?style=flat-square&logo=expo)
![React Native 0.79](https://img.shields.io/badge/React%20Native-0.79.6-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%26%20RPCs-3ECF8E?style=flat-square&logo=supabase)
![Clerk Auth](https://img.shields.io/badge/Auth-Clerk-6C47FF?style=flat-square&logo=clerk)

---

## Overview

**බාස් (Baas)** is a full-stack, cross-platform (Android, iOS, and Web) marketplace built with **Expo Router**, **Clerk**, and **Supabase**, paired with a standalone **Operations & KYC Admin Workstation** in [`admin/`](./admin).

| Surface | Key Capabilities | Entry Point |
| :--- | :--- | :--- |
| **Customer App** | Service discovery, map & category search, direct bookings, 4-step public gig posting, offer comparison, live job tracking, quick completion confirmation, Card/Cash checkout, PDF invoices, and worker reviews. | [`app/(tabs)/`](./app/(tabs)) |
| **Worker (Pro) Portal** | NIC/KYC verification flow, availability toggle, summary stats, nearby & open customer gigs feed, offer submission/update/withdrawal, quotation builder, live job timer (`HH:MM:SS`), earnings & fee ledger, and portfolio manager. | [`app/(worker)/`](./app/(worker)) |
| **Admin Workstation** | Standalone Express + Supabase `service_role` dashboard for live chat moderation, worker KYC inspection & approval, bookings/payments ledger, category rate management, and `Ctrl+K` command palette. | [`admin/`](./admin) |

---

## Tech Stack

- **Mobile & Web Framework**: [Expo](https://expo.dev) (`~53.0.27`), [Expo Router](https://docs.expo.dev/router/introduction) (`~5.1.11`, typed routes), React Native (`0.79.6`), React (`19.0.0`)
- **Language**: TypeScript (`~5.8.3`)
- **Authentication**: [Clerk](https://clerk.com) (`@clerk/expo`) — email/password, 6-digit OTP verification, password reset, and secure token persistence
- **Backend & Database**: [Supabase](https://supabase.com) (`@supabase/supabase-js`) — Postgres tables, RLS policies, RPC lifecycle functions, Storage buckets, and Deno Edge Function (`booking-assistant`)
- **UI & Native Modules**: `react-native-reanimated`, `lucide-react-native`, `react-native-maps`, `react-native-svg`, `expo-image`, `expo-location`, `expo-image-picker`, `expo-print`, `expo-sharing`, `expo-haptics`
- **Admin Console**: Node.js + Express (`admin/server.mjs`) with vanilla HTML/CSS/JS frontend
- **Localization**: Trilingual (`en`, `si`, `ta`) via [`context/LanguageContext.tsx`](./context/LanguageContext.tsx) and [`constants/translations.ts`](./constants/translations.ts)

---

## Prerequisites

- **Node.js** `18+` (LTS recommended) and **npm**
- **Expo Go** on a physical Android/iOS device, or **Android Studio** / **Xcode** for simulators, or a modern web browser
- A **Clerk** project (Publishable Key)
- A **Supabase** project (Project URL, Publishable/Anon Key, and Service Role Key for the admin console)

---

## Getting Started (Mobile & Web App)

### 1. Clone and install dependencies

```bash
git clone https://github.com/Perfee123/Baas.git
cd Baas
npm install
```

### 2. Configure environment variables

Copy the example environment file and populate your Clerk and Supabase credentials:

```bash
# macOS / Linux
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Edit `.env`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_your_key
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_key
```

> **Note:** Never commit `.env` files or place `SUPABASE_SERVICE_ROLE_KEY` in the mobile app bundle.

### 3. Apply Supabase migrations

Ensure all SQL migrations in [`supabase/migrations/`](./supabase/migrations) are applied to your Supabase Postgres database (via the Supabase CLI or Supabase SQL Editor), and optionally deploy the Edge Function in [`supabase/functions/booking-assistant/`](./supabase/functions/booking-assistant).

```bash
# Optional: if using Supabase CLI
npx supabase db push
npx supabase functions deploy booking-assistant
```

### 4. Start the Expo development server

```bash
npx expo start
```

Choose a target from the Expo Dev Tools CLI or launch directly:

```bash
npm run android   # Build & run native Android dev client (expo run:android)
npm run ios       # Build & run native iOS dev client (expo run:ios)
npm run web       # Launch in web browser (expo start --web)
```

Or scan the QR code using **Expo Go** on Android/iOS.

> **Note on Native Modules:** Packages such as `react-native-maps` and `expo-secure-store` behave best in a native development build (`npx expo run:android` / `npx expo run:ios` or `npx eas-cli@latest build --profile development`).

---

## Running the Admin Workstation

The Operations & KYC Admin Panel lives in [`admin/`](./admin) and runs independently from the mobile app.

### 1. Configure admin environment variables

```bash
cd admin
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

Fill in `admin/.env`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ADMIN_USERNAME=admin
ADMIN_PASSWORD=change-this-strong-password
ADMIN_SESSION_SECRET=replace-with-a-long-random-secret-string
PORT=4000
# CLERK_SECRET_KEY=sk_test_...   # Optional: backfill user emails from Clerk
```

### 2. Install & start

```bash
npm install
npm start       # or `npm run dev` for watch mode
```

Open **`http://localhost:4000`** in your browser. See [`admin/README.md`](./admin/README.md) for deployment instructions (Vercel, Render, Railway, Fly.io).

---

## Available Scripts & Verification

Run from the repository root:

| Command | Description |
| :--- | :--- |
| `npm start` / `npx expo start` | Start the Metro bundler / Expo Dev Server |
| `npm run web` | Start Expo Web |
| `npm run android` | Compile and run native Android app |
| `npm run ios` | Compile and run native iOS app |
| `npm run lint` / `npx expo lint` | Run ESLint (`eslint-config-expo`) |
| `npx tsc --noEmit` | Run strict TypeScript typechecking |
| `npx expo-doctor` | Diagnose Expo SDK and dependency compatibility |

Always verify before committing:

```bash
npx tsc --noEmit
npx expo lint
```

---

## Project Structure

```text
Baas/
├── app/                              # Expo Router file-based screens & layouts
│   ├── _layout.tsx                   # Root providers (Clerk, Auth, AppState, Language) & role route guards
│   ├── (auth)/                       # Login, signup, OTP verify, forgot password, role picker, onboarding
│   ├── (tabs)/                       # Customer tabs (Home, Explore, Bookings, Inbox, Profile + completion prompt)
│   ├── (worker)/                     # Worker tabs (Home, Jobs/Gigs, Bookings, Chats, Earnings, Profile)
│   ├── book-service.tsx              # Direct booking wizard
│   ├── post-gig.tsx                  # 4-step public gig posting wizard
│   ├── booking-detail.tsx            # Direct booking & gig overview
│   ├── job-timer.tsx                 # Live HH:MM:SS elapsed job timer for active bookings
│   ├── job-completion.tsx            # Mutual work completion & summary
│   ├── create-quotation.tsx          # Worker quotation builder
│   ├── manage-portfolio.tsx          # Worker portfolio upload & management
│   ├── checkout.tsx                  # Card / Cash checkout, promo codes, PDF receipt
│   ├── add-card.tsx                  # Saved payment card manager
│   ├── chat/[id].tsx                 # Real-time job chat, approvals & negotiation
│   └── worker/[id].tsx               # Public worker profile, reviews & portfolio
├── components/
│   ├── auth/                         # AuthScaffold, WorkerRegistrationForm
│   ├── home/                         # LocationSheet, NotificationsSheet
│   ├── marketplace/                  # DirectBooking*, WorkerDashboard, WorkerRequestsScreen, GigDetailModal, ReviewWorkerSheet
│   ├── profile/                      # Shared ProfileScreen
│   └── ui/                           # Strict Light Mode primitives (Button, Card, Input, BottomSheetModal, HomeMap, etc.)
├── context/
│   ├── AuthContext.tsx               # Clerk session + Supabase profile/role hydration
│   ├── AppStateContext.tsx           # Categories, workers, gigs, offers, cards, addresses, threads
│   └── LanguageContext.tsx           # EN / SI / TA localization context
├── constants/
│   ├── theme.ts                      # Design tokens (Colors, Typography, Radii, Spacing)
│   ├── translations.ts               # Trilingual strings (EN / සිංහල / தமிழ்)
│   └── sriLankaCities.ts             # Sri Lankan district/city directory
├── lib/                              # Supabase client, direct booking RPCs, open gigs, worker dashboard, prefs
├── utils/                            # Validation, LKR formatting, PDF generator, maps/coords, contact links, haptics
├── types/database.ts                 # Shared TypeScript database & domain types
├── supabase/
│   ├── migrations/                   # Postgres schema, RLS, RPCs & audit migrations
│   └── functions/booking-assistant/  # Supabase Edge Function
└── admin/                            # Standalone Express + Supabase Operations Workstation
```

---

## Design & Architecture Notes

- **Strict Light Mode**: Configured with `"userInterfaceStyle": "light"` in [`app.json`](./app.json) using centralized tokens in [`constants/theme.ts`](./constants/theme.ts).
- **Role-Based Route Protection**: Root and layout guards in [`app/_layout.tsx`](./app/_layout.tsx), [`app/(tabs)/_layout.tsx`](./app/(tabs)/_layout.tsx), and [`app/(worker)/_layout.tsx`](./app/(worker)/_layout.tsx) isolate Customer and Worker routes cleanly.
- **Currency & Locale**: All monetary amounts are formatted in Sri Lankan Rupees (`LKR`) via `formatLkr()` / `formatLkrMinorUnits()` in [`utils/validation.ts`](./utils/validation.ts).

---

## Building for Production (EAS)

Use [EAS CLI](https://docs.expo.dev/eas/) to build and distribute cloud binaries or OTA updates:

```bash
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview
npx eas-cli@latest update --branch production
```
