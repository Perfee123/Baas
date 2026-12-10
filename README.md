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

## Highlights

- **Customer Experience** — Search and filter skilled tradespeople by category, area, and rating; book directly or post a public gig; compare worker offers; follow live 5-stage progress; confirm completion; pay via Card or Cash; download PDF invoices; and leave reviews.
- **Worker (Pro) Experience** — Guided onboarding and verification, live availability toggle, nearby customer gig discovery, offer submission and management, quotation builder, live job timer, and earnings tracking.
- **In-App Messaging** — Real-time job threads with photo sharing, quotation approvals, negotiation, and quick phone/WhatsApp handoffs.
- **Trilingual & Local-First** — Full **English**, **සිංහල (Sinhala)**, and **தமிழ் (Tamil)** support with Sri Lankan Rupee (`LKR`) formatting and district/city coverage.

---

## Prerequisites

Make sure you have the following installed before running the app:

- **Node.js** `18+` (LTS recommended) and **npm**
- **Expo Go** on your Android or iOS device *(quickest way to preview)*
- **Android Studio** (Android Emulator) and/or **Xcode** (iOS Simulator, macOS only) if running native builds locally
- **Clerk** and **Supabase** accounts with project keys ready

---

## How to Run

### 1. Clone the repository & install dependencies

```bash
git clone https://github.com/Perfee123/Baas.git
cd Baas
npm install
```

### 2. Set up environment variables

Create a `.env` file in the project root from `.env.example`:

```bash
# macOS / Linux
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Open `.env` and add your public client keys:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_your_key
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_key
```

> **Where to find these keys:**
> - `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_KEY` → Supabase Dashboard → **Project Settings → API** (use the publishable/client key only).
> - `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` → Clerk Dashboard → **Configure → API Keys**.

### 3. Prepare the database (new Supabase projects)

If you are pointing the app to a fresh Supabase project, apply the SQL migrations in [`supabase/migrations/`](./supabase/migrations) via the Supabase CLI or SQL Editor:

```bash
npx supabase db push
```

### 4. Start the app

Start the Metro bundler / Expo Dev Server:

```bash
npx expo start
```

Once the QR code and menu appear, launch on your preferred target:

| Target | Command or Action | Best For |
| :--- | :--- | :--- |
| **Physical Device (Expo Go)** | Scan the QR code with **Expo Go** (Android) or **Camera** (iOS) | Fast UI testing on a real phone |
| **Web Browser** | Press `w` in the terminal, or run `npm run web` | Quick desktop layout & flow checks |
| **Android Emulator** | Press `a` in the terminal (requires emulator running), or `npm run android` | Full native Android testing (Maps, SecureStore) |
| **iOS Simulator** *(macOS)* | Press `i` in the terminal, or `npm run ios` | Full native iOS testing |

> **Tip:** If you experience stale bundle or environment variable issues after editing `.env`, restart Metro with a clean cache:
> ```bash
> npx expo start -c
> ```

---

## Development & Verification Scripts

| Command | Description |
| :--- | :--- |
| `npm start` | Start the Expo development server (`expo start`) |
| `npm run android` | Build and run the native Android development app |
| `npm run ios` | Build and run the native iOS development app |
| `npm run web` | Start the app in a web browser |
| `npm run lint` | Run ESLint (`expo lint`) |
| `npx tsc --noEmit` | Run TypeScript typechecking |
| `npx expo-doctor` | Check Expo SDK & dependency compatibility |

---

## Troubleshooting

- **Missing env error on launch**: Verify `.env` exists in the project root, uses `EXPO_PUBLIC_SUPABASE_KEY` starting with `sb_publishable_`, and restart with `npx expo start -c`.
- **Native module differences in Expo Go**: Features such as native maps or secure storage work best in a development build (`npm run android` / `npm run ios` or an EAS development build).
- **Android Metro connection**: If Expo Go on Android cannot reach the dev server on Wi-Fi, run `npx expo start --tunnel`.
