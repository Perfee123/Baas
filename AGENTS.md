This is an Expo/React Native mobile application (**බාස් / Baas**) — an on-demand skilled trades marketplace for Sri Lanka. Prioritize mobile-first patterns, performance, and cross-platform compatibility (Android, iOS, and Web).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint (`npx expo lint` or `npx eslint .`) and typecheck (`npx tsc --noEmit`) before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `app/` (at the project root, not `src/app/`) — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (`components/`, `context/`, `constants/`, `lib/`, `types/`, `utils/`) outside `app/`.
- Path alias `@/*` maps to the project root (e.g., `@/components/ui/Button`, `@/constants/theme`).
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Architecture & Conventions

### Authentication & Role Routing
- **Clerk** (`@clerk/expo`) handles authentication; **Supabase** (`profiles` table) stores user profile & onboarding state via `context/AuthContext.tsx`.
- `app/_layout.tsx` manages route guards via `Stack.Protected` and `useSegments()`:
  - Unauthenticated users → `/(auth)/login`
  - Authenticated without `roleSelected` → `/(auth)/choose-role`
  - Role selected without `onboardingCompleted` → `/(auth)/about-you`
  - Completed customers → `/(tabs)`
- **Worker Role**: `types/database.ts` defines `UserRole = 'customer' | 'worker' | 'admin'`. Currently `app/(auth)/choose-role.tsx` disables the `worker` card (`disabled: true`). When building the Worker section, add an `app/(worker)/` route group and branch on `profile?.role === 'worker'` in `app/_layout.tsx`.

### State & Data
- `context/AppStateContext.tsx` holds marketplace categories, workers, customer jobs/gigs, chat threads, saved cards (max 2), saved addresses, and notifications.
- Database types live in `types/database.ts`; Postgres migrations live in `supabase/migrations/`.
- Currency is Sri Lankan Rupees (`LKR`), formatted via `formatLkr()` in `utils/validation.ts`.

### Design System & Template
- **Strict Light Mode only** (`userInterfaceStyle: "light"` in `app.json`). Do not add dark-mode variants.
- Always use tokens from `constants/theme.ts`:
  - `Colors`: `background` (`#FFFFFF`), `surface` (`#F8FAFC`), `surfaceTint` (`#EFF6FF`), `primary` (`#1E40AF`), `primaryBright` (`#2563EB`), `secondary` (`#0F766E`), `textPrimary` (`#0B1324`), `textSecondary` (`#475569`), `border` (`#E2E8F0`), `danger` (`#DC2626`), `success` (`#059669`), `amber` (`#D97706`).
  - `Typography.fonts`: `PlusJakartaSans_700Bold`, `PlusJakartaSans_600SemiBold`, `Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`.
  - `Radii` & `Spacing`: use standard spacing/radius tokens for cards, inputs, and pills.
- Reuse shared primitives in `components/ui/` (`Button`, `Card`, `Input`, `BottomSheetModal`, `ScreenHeader`, `SegmentedControl`, `StatusBanner`, `ConstructionLoader`).
- Use `useSafeAreaInsets()` from `react-native-safe-area-context` on all screens (`edgeToEdgeEnabled: true` on Android).
- For screens with text inputs, handle Android + iOS keyboard scrolling properly (avoid relying solely on `KeyboardAvoidingView` on Android without `ScrollView` bottom padding / `measureInWindow` scroll-into-view).

### Localization (i18n)
- The app is trilingual (`en`, `si`, `ta`). Never hardcode user-facing copy when adding new screens—add keys to `constants/translations.ts` across all three languages and read them with `const { t } = useLanguage()`.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
