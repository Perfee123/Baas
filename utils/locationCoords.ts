import { Linking } from 'react-native';
import { COLOMBO_REGION } from '@/constants/theme';

const AREA_COORDS: Record<string, { latitude: number; longitude: number }> = {
  'colombo 01': { latitude: 6.9344, longitude: 79.8428 },
  'colombo 02': { latitude: 6.9195, longitude: 79.8528 },
  'colombo 03': { latitude: 6.9061, longitude: 79.8515 },
  'colombo 04': { latitude: 6.8906, longitude: 79.8576 },
  'colombo 05': { latitude: 6.8825, longitude: 79.8781 },
  'colombo 06': { latitude: 6.8732, longitude: 79.8617 },
  'colombo 07': { latitude: 6.9089, longitude: 79.8693 },
  'colombo 08': { latitude: 6.9147, longitude: 79.8822 },
  'colombo 09': { latitude: 6.9371, longitude: 79.8797 },
  'colombo 10': { latitude: 6.9296, longitude: 79.8655 },
  nugegoda: { latitude: 6.8649, longitude: 79.8997 },
  dehiwala: { latitude: 6.8511, longitude: 79.866 },
  'mount lavinia': { latitude: 6.8301, longitude: 79.8656 },
  maharagama: { latitude: 6.848, longitude: 79.9265 },
  kotte: { latitude: 6.8905, longitude: 79.9083 },
  battaramulla: { latitude: 6.8979, longitude: 79.9188 },
  moratuwa: { latitude: 6.773, longitude: 79.8816 },
  negombo: { latitude: 7.2008, longitude: 79.8737 },
  kandy: { latitude: 7.2906, longitude: 80.6337 },
  galle: { latitude: 6.0535, longitude: 80.221 },
  malabe: { latitude: 6.906, longitude: 79.9696 },
  rajagiriya: { latitude: 6.9096, longitude: 79.8966 },
  nawala: { latitude: 6.892, longitude: 79.8886 },
  wellawatte: { latitude: 6.874, longitude: 79.861 },
  kirulapone: { latitude: 6.8787, longitude: 79.879 },
};

export function resolveAreaCoordinates(area?: string | null, address?: string | null) {
  const haystack = `${area ?? ''} ${address ?? ''}`.toLowerCase();
  for (const [key, coords] of Object.entries(AREA_COORDS)) {
    if (haystack.includes(key)) {
      return coords;
    }
  }
  return {
    latitude: COLOMBO_REGION.latitude,
    longitude: COLOMBO_REGION.longitude,
  };
}

export function buildGoogleMapsDirectionsUrl(area?: string | null, address?: string | null) {
  const queryText = [address, area, 'Sri Lanka']
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
  const coords = resolveAreaCoordinates(area, address);
  const destination = queryText || `${coords.latitude},${coords.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export async function openGoogleMapsDirections(area?: string | null, address?: string | null) {
  const url = buildGoogleMapsDirectionsUrl(area, address);
  try {
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
      return true;
    }
  } catch {
    // Fallback below
  }
  const coords = resolveAreaCoordinates(area, address);
  await Linking.openURL(
    `https://maps.google.com/?q=${coords.latitude},${coords.longitude}`
  );
  return true;
}

export function formatDurationSummary(
  estimatedMinutes?: number | null,
  startIso?: string | null,
  endIso?: string | null
): string {
  let mins = typeof estimatedMinutes === 'number' && estimatedMinutes > 0 ? estimatedMinutes : 0;
  if (startIso && endIso) {
    const diffMins = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000);
    if (Number.isFinite(diffMins) && diffMins >= 5 && diffMins <= 24 * 60) {
      mins = diffMins;
    }
  }
  if (!mins) return '—';
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours > 0 && rem > 0) {
    return `${hours} ${hours === 1 ? 'Hour' : 'Hours'} ${rem} ${rem === 1 ? 'Min' : 'Mins'}`;
  }
  if (hours > 0) {
    return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
  }
  return `${rem} ${rem === 1 ? 'Min' : 'Mins'}`;
}
