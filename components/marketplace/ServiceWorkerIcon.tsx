import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors } from '@/constants/theme';

export const WORKER_PALETTES: Record<
  string,
  { bg: string; shirt: string; hat: string; hatBrim: string; badge: string }
> = {
  electrician: {
    bg: '#FEF3C7',
    shirt: '#1E40AF',
    hat: '#F59E0B',
    hatBrim: '#D97706',
    badge: '#FBBF24',
  },
  plumber: {
    bg: '#DBEAFE',
    shirt: '#2563EB',
    hat: '#1D4ED8',
    hatBrim: '#1E3A8A',
    badge: '#60A5FA',
  },
  carpenter: {
    bg: '#FFEDD5',
    shirt: '#9A3412',
    hat: '#EA580C',
    hatBrim: '#C2410C',
    badge: '#FDBA74',
  },
  painter: {
    bg: '#E0E7FF',
    shirt: '#0F766E',
    hat: '#4F46E5',
    hatBrim: '#3730A3',
    badge: '#818CF8',
  },
  gardener: {
    bg: '#D1FAE5',
    shirt: '#047857',
    hat: '#10B981',
    hatBrim: '#065F46',
    badge: '#6EE7B7',
  },
  contractor: {
    bg: '#FEF3C7',
    shirt: '#334155',
    hat: '#F59E0B',
    hatBrim: '#B45309',
    badge: '#FDE68A',
  },
  'ac-technician': {
    bg: '#CCFBF1',
    shirt: '#0F766E',
    hat: '#0284C7',
    hatBrim: '#0369A1',
    badge: '#5EEAD4',
  },
  cleaner: {
    bg: '#E0F2FE',
    shirt: '#0284C7',
    hat: '#38BDF8',
    hatBrim: '#0369A1',
    badge: '#BAE6FD',
  },
};

/**
 * Worker/person SVG icon shown in front of each service category in Post a Gig and Worker Profile.
 */
export function ServiceWorkerIcon({
  slug,
  active,
  size = 36,
}: {
  slug: string;
  active?: boolean;
  size?: number;
}) {
  const palette = WORKER_PALETTES[slug] ?? {
    bg: '#EFF6FF',
    shirt: Colors.primary,
    hat: Colors.primaryBright,
    hatBrim: Colors.primary,
    badge: '#93C5FD',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Circle
        cx="20"
        cy="20"
        r="19"
        fill={active ? '#FFFFFF' : palette.bg}
        stroke={active ? Colors.primaryBright : 'transparent'}
        strokeWidth="1.5"
      />
      <Path
        d="M9 34.5C9.8 28.4 14.3 25.5 20 25.5C25.7 25.5 30.2 28.4 31 34.5"
        fill={palette.shirt}
      />
      <Path d="M16.5 25.8L20 30L23.5 25.8" fill={palette.badge} />
      <Rect x="17.8" y="21.5" width="4.4" height="4.5" rx="2" fill="#FDBA74" />
      <Circle cx="20" cy="17.5" r="5.5" fill="#FED7AA" />
      <Path
        d="M14 16C14 12.2 16.6 9.8 20 9.8C23.4 9.8 26 12.2 26 16H14Z"
        fill={palette.hat}
      />
      <Rect x="12.5" y="15.2" width="15" height="2.4" rx="1.2" fill={palette.hatBrim} />
      <Rect x="18.7" y="11" width="2.6" height="3.2" rx="1" fill="#FFFFFF" opacity={0.85} />
    </Svg>
  );
}
