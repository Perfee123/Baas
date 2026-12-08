<div align="center">
  <img src="./assets/images/icon.png" alt="Baas Logo" width="120" />
  <h1>Baas (බාස්)</h1>
  <hr />
  <p>An on-demand skilled trades marketplace for Sri Lanka — find verified pros, manage bookings, and track jobs end-to-end.</p>
  <p>
    <img src="https://img.shields.io/badge/platform-Android%20%7C%20iOS%20%7C%20Web-007ec6?style=flat-square" alt="Platform: Android, iOS, Web" />
    <img src="https://img.shields.io/badge/built%20with-Expo%20%26%20React%20Native-e05d44?style=flat-square" alt="Built with Expo and React Native" />
    <img src="https://img.shields.io/badge/languages-EN%20%C2%B7%20%E0%B7%83%E0%B7%92%E0%B6%82%E0%B7%84%E0%B6%BD%20%C2%B7%20%E0%AE%A4%E0%AE%AE%E0%AE%BF%E0%AE%B4%E0%AF%8D-4c1?style=flat-square" alt="Languages: English, Sinhala, Tamil" />
  </p>
</div>

---

## Features

- **Customer Experience** — Browse tradespeople by category, location, and rating; send direct booking requests or post public gigs; compare incoming offers; track live progress; confirm completion; pay by Card or Cash; download PDF receipts; and leave reviews.
- **Worker (Pro) Experience** — Complete onboarding and verification, toggle availability, browse nearby open gigs, submit and manage offers, send itemized quotations, track active work with a live job timer, and monitor earnings.
- **Real-Time Communication** — In-app job threads with photo sharing, quotation approvals, negotiation, and quick phone/WhatsApp handoffs.
- **Trilingual Support** — Full localization across **English**, **සිංහල (Sinhala)**, and **தமிழ் (Tamil)** with LKR currency formatting.

---

## Prerequisites

- **Node.js** `18+` and **npm**
- **Expo Go** (Android / iOS), **Android Studio**, **Xcode**, or a modern browser
- Configured **Clerk** and **Supabase** projects

---

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/Perfee123/Baas.git
cd Baas
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
# macOS / Linux
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Fill in your public client keys in `.env`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_your_key
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_key
```

### 3. Run the app

```bash
npx expo start
```

Or launch a specific platform directly:

```bash
npm run android   # Native Android build
npm run ios       # Native iOS build
npm run web       # Web app
```

---

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm start` | Start the Expo development server |
| `npm run android` | Build and run on Android |
| `npm run ios` | Build and run on iOS |
| `npm run web` | Run in the browser |
| `npm run lint` | Run ESLint (`expo lint`) |
| `npx tsc --noEmit` | Run TypeScript typechecking |
| `npx expo-doctor` | Check Expo SDK & dependency health |
