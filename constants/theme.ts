/**
 * Baas Design System Tokens — Pure Minimal Obsidian (Light Mode ONLY)
 * Editorial, high-craft Sri Lankan skilled-labor marketplace palette.
 */

export const Colors = {
  // Surfaces
  background: '#FFFFFF',
  surfaceSecondary: '#F6F7F9',
  surfaceMuted: '#EEF1F4',

  // Borders & Dividers
  border: '#E5E7EB',
  borderFocused: '#111827',
  borderError: '#FCA5A5',

  // Typography
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  textTertiary: '#9CA3AF',
  textInverse: '#FFFFFF',

  // Primary Accent (Pure Minimal Obsidian)
  accent: '#111827',
  accentPressed: '#1F2937',
  accentSoft: '#F3F4F6',
  accentBorder: '#D1D5DB',

  // Semantic Badges
  success: '#047857',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',

  warning: '#B45309',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',

  error: '#B91C1C',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',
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
