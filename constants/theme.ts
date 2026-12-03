/**
 * Baas Design System — Strict Light / White Mode only (no dark mode).
 */

export const Colors = {
  // Core Surfaces
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceSecondary: '#F8FAFC',
  surfaceTint: '#EFF6FF',
  surfaceMuted: '#F1F5F9',

  // Primary & Accent Tokens
  primary: '#1E40AF', // Deep Cobalt
  primaryBright: '#2563EB', // Royal Blue buttons / active states
  accent: '#2563EB', // Alias for Royal Blue primary CTA
  accentPressed: '#1E40AF', // Deep Cobalt pressed / hero
  accentSoft: '#EFF6FF',
  accentBorder: '#BFDBFE',
  accentSecondary: '#1E40AF',

  // Secondary Accents
  secondary: '#0F766E', // Deep Teal
  secondarySoft: '#F0FDFA',
  secondaryBorder: '#99F6E4',
  amber: '#D97706', // Warm Amber accents
  warning: '#D97706',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',

  // Semantic Status
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',

  success: '#059669',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',

  // Typography
  textPrimary: '#0B1324',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  textTertiary: '#94A3B8',
  textInverse: '#FFFFFF',

  // Borders
  border: '#E2E8F0', // Cards & dividers
  borderInput: '#CBD5E1', // Input boxes
  borderFocused: '#2563EB',
  borderError: '#DC2626',
} as const;

export const Radii = {
  sm: 10,
  input: 14,
  card: 18,
  cardLg: 24,
  pill: 9999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Typography = {
  fonts: {
    headingBold: 'PlusJakartaSans_700Bold',
    headingSemiBold: 'PlusJakartaSans_600SemiBold',
    bodyRegular: 'Inter_400Regular',
    bodyMedium: 'Inter_500Medium',
    bodySemiBold: 'Inter_600SemiBold',
  },
  sizes: {
    display: 30,
    h1: 26,
    h2: 20,
    h3: 17,
    body: 15,
    callout: 14,
    caption: 13,
    micro: 12,
  },
} as const;

export const COLOMBO_REGION = {
  latitude: 6.9271,
  longitude: 79.8612,
  latitudeDelta: 0.045,
  longitudeDelta: 0.045,
};
