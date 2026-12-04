# බාස් (Baas) — On-Demand Skilled Trades Marketplace (Sri Lanka)

**Baas (බාස්)** is an Expo / React Native mobile application connecting homeowners and businesses across Sri Lanka with verified local tradespeople (Electricians, Plumbers, Carpenters, Painters, Gardeners, Contractors, AC Technicians, and Cleaners).

Currently, the **Customer** experience is implemented end-to-end. The **Worker (Pro)** section is scoped for the next phase (currently marked as *Under Maintenance* on the role selection screen).

---

## Tech Stack

- **Framework**: [Expo](https://expo.dev) (`~53.0.27`) with [Expo Router](https://docs.expo.dev/router/introduction) (`~5.1.11`, typed routes) & React Native (`0.79.6`)
- **Language**: TypeScript (`~5.8.3`)
- **Authentication**: [Clerk](https://clerk.com) (`@clerk/expo`) for email/password sign-up, OTP verification, sign-in, password reset, and session management
- **Backend / Database**: [Supabase](https://supabase.com) (`@supabase/supabase-js`) with Postgres migrations in `supabase/migrations/`
- **UI & Animations**: `react-native-reanimated`, `lucide-react-native`, `react-native-svg`, `expo-image`, `react-native-maps`
- **Utilities**: `expo-print` & `expo-sharing` (PDF invoices/receipts), `expo-location`, `expo-image-picker`, `expo-haptics`, `@react-native-async-storage/async-storage`
- **Localization**: Trilingual support (**English**, **සිංහල / Sinhala**, **தமிழ் / Tamil**) via `context/LanguageContext.tsx` and `constants/translations.ts`

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your keys:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_your_key
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_key
```

### 3. Start the dev server

```bash
npx expo start
```

You can run the app in:
- **Expo Go** (scan the QR code)
- **Android Emulator** (`npx expo start --android`)
- **iOS Simulator** (`npx expo start --ios`)
- **Web** (`npx expo start --web`)

### 4. Lint & Typecheck

```bash
npx tsc --noEmit
npx expo lint
```

---

## Project Structure

```text
app/                        # Expo Router screens & layouts (file-based routing)
├── _layout.tsx             # Root layout: fonts, Clerk, SafeArea, Auth & AppState providers, route guards
├── (auth)/                 # Authentication & onboarding flow
│   ├── _layout.tsx         # Protected auth stack
│   ├── login.tsx           # Welcome Back sign-in
│   ├── signup.tsx          # Create Account with live password rules
│   ├── verify-otp.tsx      # 6-digit email OTP verification
│   ├── forgot-password.tsx # 3-step password reset flow
│   ├── choose-role.tsx     # Customer vs Worker (Worker currently disabled/maintenance)
│   └── about-you.tsx       # Profile setup (name, phone, avatar, Colombo/SL address & map pin)
├── (tabs)/                 # Main Customer Tab Navigator
│   ├── index.tsx           # Home: search, map preview, quick tasks, promos, featured pros
│   ├── explore.tsx         # Browse/filter pros by category & rating
│   ├── bookings.tsx        # Active bookings, Open Gigs (offers/edit/pause/delete), Completed & Cancelled
│   ├── chats.tsx           # Messaging inbox with pros
│   └── profile.tsx         # Settings, saved cards (2 slots), addresses, language, security, logout
├── book-service.tsx        # Direct booking flow (calendar, time slots, location, issue, summary)
├── post-gig.tsx            # 4-step public gig wizard (category/details, media/budget, notes/timeline, review)
├── booking-detail.tsx      # Full booking breakdown, stage tracker, cancel/rebook, invoice
├── checkout.tsx            # Card/Cash checkout, spend-based promo codes (SPEND800, SAVE500, BAAS30), PDF receipt
├── add-card.tsx            # Live card preview + validation + encryption info sheet
├── worker/[id].tsx         # Worker profile, stats, bio, portfolio, reviews, Book Now / Chat
├── worker-portfolio.tsx    # Worker portfolio gallery
├── worker-reviews.tsx      # Worker reviews list
├── chat/[id].tsx           # Job chat thread with approval cards, negotiation & photo sharing
├── promo/[id].tsx          # Promo offer details & copy code
├── search.tsx              # Global search across categories & workers
├── account-security.tsx    # Account security settings
├── change-password.tsx     # Password update flow
└── legal.tsx               # Terms of Service & Privacy Policy

components/                 # Reusable UI & domain components
├── auth/AuthScaffold.tsx   # Patterned hero + curved white sheet + keyboard-aware scroll
├── home/                   # LocationSheet, NotificationsSheet
├── marketplace/            # WorkerCard, BookingStageTracker, CategorySvgIcon, WorkerProfileModal
└── ui/                     # Button, Card, Input, BottomSheetModal, BaasLogo, HomeMap, OtpInput, etc.

context/
├── AuthContext.tsx         # Clerk auth + Supabase `profiles` hydration & onboarding state
├── AppStateContext.tsx     # Marketplace data, bookings, gigs, chats, cards, addresses, notifications
└── LanguageContext.tsx     # EN / SI / TA language state & `t()` helper

constants/
├── theme.ts                # Design system tokens (Strict Light Mode, Colors, Radii, Spacing, Typography)
└── translations.ts         # All EN / SI / TA strings

lib/
├── supabase.ts             # Supabase client
└── customerPrefs.ts        # AsyncStorage helpers for saved addresses, cards, notifications

types/
└── database.ts             # Shared TypeScript interfaces (`Profile`, `Worker`, `Job`, `UserRole`, etc.)

utils/
├── pdfGenerator.ts         # HTML + raw PDF 1.4 generator & share/print helpers
├── validation.ts           # LKR formatting, Sri Lankan phone/email/password validation
├── locationHelper.ts       # Expo Location & reverse geocoding helpers
├── clerkErrors.ts          # Friendly Clerk error mapping
└── haptics.ts              # Cross-platform haptic feedback wrappers

supabase/migrations/        # Postgres schema migrations
```

---

## What Is Built (Customer Side)

- **Auth & Onboarding**: Clerk email/password auth, 6-digit OTP verification, password reset, role picker, and profile setup with Sri Lankan phone validation (`+94`) and map pin selection.
- **Discovery & Search**: Home dashboard with quick tasks, spend-based promo banners, map view (`HomeMap` native + web), category explorer, and worker profile/portfolio/reviews pages.
- **Direct Booking & Public Gig Posting**:
  - **Direct Booking** (`book-service.tsx`): 30-day calendar picker with quick date pills, time slots + custom time stepper, location picker, issue description, and instant chat thread creation.
  - **Post a Gig** (`post-gig.tsx`): 4-step wizard supporting up to 10 photos, optional 5-minute video, min/max LKR budget, priority tiers (Standard/Urgent/Emergency), timeline, and phone/WhatsApp preference.
- **Bookings & Gig Management** (`bookings.tsx`):
  - **Active**: Live `BookingStageTracker`, chat shortcut, checkout/invoice access, and booking details.
  - **Open Gigs**: Review incoming pro offers, edit gig, pause/reactivate gig, or delete gig.
  - **Completed / Cancelled**: View/download PDF invoices, leave star ratings + LKR tips, rebook, and toggle cancelled bookings.
- **In-App Chat & Negotiation** (`chat/[id].tsx`): Text & image messaging, pro approval cards with itemized materials, and customer counter-offer negotiation.
- **Checkout & Receipts** (`checkout.tsx`, `add-card.tsx`): Card (up to 2 saved slots) & Cash on Completion, spend-based promo codes (`SPEND800`, `SAVE500`, `BAAS30`), and downloadable/printable PDF receipts.

---

## Handoff Notes for the Worker Section

The codebase is ready for the **Worker (Pro)** experience to be built alongside the existing Customer flow:

1. **Role Enablement**:
   - `types/database.ts` already defines `UserRole = 'customer' | 'worker' | 'admin'`.
   - `app/(auth)/choose-role.tsx` has the `worker` card stubbed with `disabled: true` and an *Under Maintenance* badge—enable this option when worker routes are ready.
2. **Recommended Route Separation**:
   - Create a dedicated `app/(worker)/` route group (mirroring `app/(tabs)/`) and guard it in `app/_layout.tsx` using `profile.role === 'worker'` so customers and workers get tailored tab navigators while sharing `components/ui/`, `constants/theme.ts`, and `utils/`.
3. **Shared Contracts**:
   - Reuse `Colors`, `Radii`, `Spacing`, and `Typography` from `constants/theme.ts` (strict Light Mode, Deep Cobalt `#1E40AF`, Royal Blue `#2563EB`, Inter + Plus Jakarta Sans).
   - Reuse `Job`, `Worker`, `ServiceCategory`, `JobStatus`, and `ApprovalStatus` from `types/database.ts`.
   - Add new worker UI strings to `constants/translations.ts` across all three locales (`en`, `si`, `ta`).
