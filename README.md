<div align="center">
  <img src="./assets/images/icon.png" alt="Baas Logo" width="110" />
  <h1>Baas (බාස්)</h1>
  <p>An on-demand skilled trades marketplace for Sri Lanka — find verified pros, book services, and track jobs end-to-end.</p>
  <p>
    <img src="https://img.shields.io/badge/platform-Android%20%7C%20iOS%20%7C%20Web-007ec6?style=flat-square" alt="Platform: Android | iOS | Web" />
    <img src="https://img.shields.io/badge/built%20with-Expo%20%26%20React%20Native-e05d44?style=flat-square" alt="Built with Expo and React Native" />
    <img src="https://img.shields.io/badge/languages-EN%20%C2%B7%20%E0%B7%83%E0%B7%92%E0%B6%82%E0%B7%84%E0%B6%BD%20%C2%B7%20%E0%AE%A4%E0%AE%AE%E0%AE%BF%E0%AE%B4%E0%AF%8D-4c1?style=flat-square" alt="Languages: English, Sinhala, Tamil" />
  </p>
</div>

---

## About Baas

Finding a reliable electrician, plumber, carpenter, painter, or AC technician in Sri Lanka usually relies on word-of-mouth, unclear pricing, and unverified contacts.

**Baas (බාස්)** solves this with a mobile-first, trilingual marketplace that connects homeowners and businesses with verified local tradespeople across Sri Lanka — featuring upfront `LKR` hourly rates, direct requests or open public gigs, structured 5-stage job tracking, real-time chat with itemized quotations, live job timers, and Card or Cash settlement.

---

## App Preview

<div align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="./assets/screenshots/customer-home.png" alt="Customer Home & Active Booking" width="220" /><br/>
        <sub><b>Customer Home</b><br/>Active tracker & quick search</sub>
      </td>
      <td align="center" width="33%">
        <img src="./assets/screenshots/browse-pros.png" alt="Browse Verified Pros" width="220" /><br/>
        <sub><b>Browse Pros</b><br/>Filter by trade, rating & LKR rate</sub>
      </td>
      <td align="center" width="33%">
        <img src="./assets/screenshots/job-overview.png" alt="Job Overview & Card/Cash Payment" width="220" /><br/>
        <sub><b>Job Overview & Checkout</b><br/>5-stage milestone & Card/Cash pay</sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="./assets/screenshots/live-timer.png" alt="Live Job Timer" width="220" /><br/>
        <sub><b>Live Job Timer</b><br/>Real-time elapsed work clock</sub>
      </td>
      <td align="center" width="33%">
        <img src="./assets/screenshots/worker-dashboard.png" alt="Worker Dashboard" width="220" /><br/>
        <sub><b>Worker Dashboard</b><br/>Stats, upcoming jobs & nearby gigs</sub>
      </td>
      <td align="center" width="33%">
        <img src="./assets/screenshots/worker-gigs.png" alt="Worker Open Gigs" width="220" /><br/>
        <sub><b>Open Customer Gigs</b><br/>Urgency filters & instant offers</sub>
      </td>
    </tr>
  </table>
</div>

---

## Key Features

### Customer Experience
- **Discover & Compare Pros**: Browse verified tradespeople by category, location, rating, and upfront `LKR` hourly rate, with full profiles, reviews, and past work portfolios.
- **Direct Booking or Public Gigs**: Schedule a specific pro directly with calendar/time slots and issue photos, or broadcast an open gig with budget range and urgency tier to collect competing offers.
- **5-Stage Job Tracking**: Track every booking across `Request Sent → Confirmed → Arrived → In Progress → Done`, complete with a live elapsed work timer and one-tap completion confirmation.
- **Chat, Quotations & Checkout**: Negotiate itemized quotations in real time, pay deposits/balances via saved Card or Cash on Completion, download/share PDF invoices, and rate & tip professionals.

### Worker (Pro) Experience
- **Onboarding & Verification**: Guided multi-step registration with trade selection, service coverage cities, working hours, portfolio uploads, and identity verification.
- **Pro Dashboard & Nearby Gigs**: Toggle online availability, view active/completed job stats, inspect incoming direct requests, and filter open customer gigs by trade and urgency.
- **Offers, Quotes & Live Timer**: Submit, update, or withdraw gig offers; send versioned quotations; track active job duration with a dedicated live timer; and monitor daily/weekly/monthly `LKR` earnings.

### Platform Capabilities
- **Trilingual Localization**: Instant runtime switching across **English**, **සිංහල (Sinhala)**, and **தமிழ் (Tamil)** with Sri Lankan Rupee (`LKR`) formatting and SLST timestamps.
- **Role-Isolated Navigation**: Separate Customer and Worker tab stacks protected by authentication and onboarding state guards.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **App Framework** | [Expo](https://expo.dev) (`~53.0.27`), [Expo Router](https://docs.expo.dev/router/introduction) (`~5.1.11`), React Native (`0.79.6`), React (`19.0.0`) |
| **Language** | TypeScript (`~5.8.3`) |
| **Authentication** | [Clerk](https://clerk.com) (`@clerk/expo`) — email/password, 6-digit OTP verification, password reset |
| **Backend & Database** | [Supabase](https://supabase.com) (`@supabase/supabase-js`) — PostgreSQL, Row Level Security, Storage, and Edge Functions |
| **UI & Native APIs** | `react-native-reanimated`, `lucide-react-native`, `react-native-maps`, `expo-image`, `expo-location`, `expo-image-picker`, `expo-print`, `expo-sharing`, `expo-haptics` |
| **Operations Console** | Optional standalone Node.js + Express web dashboard in [`admin/`](./admin) |

---

## Repository Structure

```text
Baas/
├── app/                   # Expo Router screens & role-protected layouts
│   ├── (auth)/            # Sign-in, sign-up, OTP, role selection, onboarding
│   ├── (tabs)/            # Customer tabs (Home, Browse, Bookings, Messages, Profile)
│   └── (worker)/          # Worker tabs (Dashboard, Jobs & Gigs, Messages, Earnings, Profile)
├── components/            # Modular UI primitives, auth flows, and marketplace cards/modals
├── constants/             # Light-mode design tokens, Sri Lankan cities, and EN/SI/TA translations
├── context/               # Auth, AppState, and Language providers
├── lib/                   # Supabase client, booking/gig helpers, and local preferences
├── utils/                 # LKR formatting, validation, PDF invoices, maps, and haptics
├── types/                 # Shared TypeScript domain and database definitions
├── assets/                # App icons, splash assets, and README screenshots
├── supabase/              # Postgres migrations and Edge Functions
└── admin/                 # Optional standalone operations web console
```

---

## Prerequisites

- **Node.js** `18+` (LTS recommended) and **npm**
- **Expo Go** on Android/iOS *(for fast device previews)*, **Android Studio** *(for Android emulator/builds)*, **Xcode** *(for iOS simulator on macOS)*, or a modern web browser
- A **Clerk** application (Publishable Key)
- A **Supabase** project (Project URL and Publishable Key)

---

## How to Run Locally

### 1. Clone the repository & install dependencies

```bash
git clone https://github.com/Perfee123/Baas.git
cd Baas
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` in the repository root:

```bash
# macOS / Linux
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Edit `.env` with your public client keys:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_your_key
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_key
```

> **Where to find these keys:**
> - **Supabase URL & Publishable Key**: Supabase Dashboard → **Project Settings → API** (use the client publishable key only; never place service keys in the mobile app).
> - **Clerk Publishable Key**: Clerk Dashboard → **Configure → API Keys**.

### 3. Set up Supabase & Clerk integration

If you are connecting a fresh Supabase project:

1. **Apply database migrations** located in [`supabase/migrations/`](./supabase/migrations):
   ```bash
   npx supabase db push
   ```
2. **Link Clerk to Supabase**: In the Supabase Dashboard under **Authentication → Sign In / Providers**, enable **Clerk** as a third-party auth provider using your Clerk domain so authenticated mobile sessions pass Row Level Security checks.
3. *(Optional)* Deploy the booking assistant Edge Function in [`supabase/functions/booking-assistant/`](./supabase/functions/booking-assistant):
   ```bash
   npx supabase functions deploy booking-assistant
   ```

### 4. Start the app

Launch the Expo development server:

```bash
npx expo start
```

Then run on any target:

| Target | Command / Shortcut | Notes |
| :--- | :--- | :--- |
| **Web Browser** | `npm run web` (or press `w`) | Fastest way to preview in desktop/mobile browser viewports |
| **Physical Phone (Expo Go)** | Scan the terminal QR code | Use **Expo Go** (Android) or **Camera** (iOS) on the same Wi-Fi |
| **Android Emulator / Device** | `npm run android` (or press `a`) | Builds native Android client (`expo run:android`) |
| **iOS Simulator / Device** *(macOS)* | `npm run ios` (or press `i`) | Builds native iOS client (`expo run:ios`) |

> **Tip:** After updating `.env`, clear the Metro cache when restarting:
> ```bash
> npx expo start -c
> ```

### 5. *(Optional)* Run the Admin Console

The standalone operations dashboard in [`admin/`](./admin) runs separately:

```bash
cd admin
cp .env.example .env   # Fill in your Supabase URL, service key, and admin login credentials
npm install
npm start              # Opens on http://localhost:4000
```

---

## Development & Verification Scripts

Run from the project root:

| Command | Description |
| :--- | :--- |
| `npm start` | Start the Expo development server (`expo start`) |
| `npm run web` | Launch the app in a web browser |
| `npm run android` | Compile and run the native Android app |
| `npm run ios` | Compile and run the native iOS app |
| `npm run lint` | Run ESLint (`expo lint`) |
| `npx tsc --noEmit` | Run strict TypeScript typechecking |
| `npx expo-doctor` | Diagnose Expo SDK and dependency compatibility |

---

## Building for Production (EAS)

Cloud builds and OTA updates are configured via [Expo Application Services (EAS)](https://docs.expo.dev/eas/):

```bash
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview
npx eas-cli@latest update --branch production
```

---

## Troubleshooting

- **Missing env error on startup**: Confirm `.env` exists in the project root, `EXPO_PUBLIC_SUPABASE_KEY` uses a `sb_publishable_...` key, and restart with `npx expo start -c`.
- **Authentication / profile fetch fails on a new backend**: Ensure Clerk is enabled under Supabase **Authentication → Third-Party Auth** and all migrations in `supabase/migrations/` have been applied.
- **Expo Go cannot connect on Wi-Fi**: Run `npx expo start --tunnel` if your local network blocks direct LAN connections to Metro.
- **Native modules (`react-native-maps`, `expo-secure-store`)**: For full native fidelity beyond Expo Go's bundled modules, run a development build (`npm run android` / `npm run ios`).
