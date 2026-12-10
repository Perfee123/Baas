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
  'colombo 11': { latitude: 6.9379, longitude: 79.8508 },
  'colombo 12': { latitude: 6.9383, longitude: 79.8602 },
  'colombo 13': { latitude: 6.9478, longitude: 79.8579 },
  'colombo 14': { latitude: 6.9498, longitude: 79.8732 },
  'colombo 15': { latitude: 6.9634, longitude: 79.8657 },
  'mount lavinia': { latitude: 6.8301, longitude: 79.8656 },
  'nuwara eliya': { latitude: 6.9497, longitude: 80.7891 },
  nugegoda: { latitude: 6.8649, longitude: 79.8997 },
  dehiwala: { latitude: 6.8511, longitude: 79.866 },
  maharagama: { latitude: 6.848, longitude: 79.9265 },
  kotte: { latitude: 6.8905, longitude: 79.9083 },
  battaramulla: { latitude: 6.8979, longitude: 79.9188 },
  moratuwa: { latitude: 6.773, longitude: 79.8816 },
  negombo: { latitude: 7.2008, longitude: 79.8737 },
  peradeniya: { latitude: 7.2699, longitude: 80.5938 },
  katugastota: { latitude: 7.3347, longitude: 80.6256 },
  kandy: { latitude: 7.2906, longitude: 80.6337 },
  galle: { latitude: 6.0535, longitude: 80.221 },
  matara: { latitude: 5.9549, longitude: 80.555 },
  malabe: { latitude: 6.906, longitude: 79.9696 },
  rajagiriya: { latitude: 6.9096, longitude: 79.8966 },
  nawala: { latitude: 6.892, longitude: 79.8886 },
  wellawatte: { latitude: 6.874, longitude: 79.861 },
  kirulapone: { latitude: 6.8787, longitude: 79.879 },
  pelawatte: { latitude: 6.8891, longitude: 79.9324 },
  thalawathugoda: { latitude: 6.8768, longitude: 79.9372 },
  kadawatha: { latitude: 7.0017, longitude: 79.9522 },
  kiribathgoda: { latitude: 6.9794, longitude: 79.9277 },
  wattala: { latitude: 6.9892, longitude: 79.8917 },
  kelaniya: { latitude: 6.9553, longitude: 79.922 },
  'ja-ela': { latitude: 7.0744, longitude: 79.8919 },
  ragama: { latitude: 7.0279, longitude: 79.9182 },
  gampaha: { latitude: 7.084, longitude: 80.0098 },
  homagama: { latitude: 6.844, longitude: 80.0024 },
  kottawa: { latitude: 6.8412, longitude: 79.965 },
  pannipitiya: { latitude: 6.8473, longitude: 79.9479 },
  boralesgamuwa: { latitude: 6.8424, longitude: 79.9016 },
  piliyandala: { latitude: 6.8018, longitude: 79.9227 },
  ratmalana: { latitude: 6.8211, longitude: 79.8732 },
  panadura: { latitude: 6.7133, longitude: 79.9041 },
  kalutara: { latitude: 6.5854, longitude: 79.9607 },
  kurunegala: { latitude: 7.4863, longitude: 80.3623 },
  jaffna: { latitude: 9.6615, longitude: 80.0255 },
  anuradhapura: { latitude: 8.3114, longitude: 80.4037 },
  polonnaruwa: { latitude: 7.9403, longitude: 81.0188 },
  ratnapura: { latitude: 6.7056, longitude: 80.3847 },
  badulla: { latitude: 6.9934, longitude: 81.055 },
  matale: { latitude: 7.4675, longitude: 80.6234 },
  kegalle: { latitude: 7.2513, longitude: 80.3464 },
  chilaw: { latitude: 7.5758, longitude: 79.7953 },
  puttalam: { latitude: 8.0408, longitude: 79.8394 },
  hambantota: { latitude: 6.1241, longitude: 81.1185 },
  trincomalee: { latitude: 8.5874, longitude: 81.2152 },
  batticaloa: { latitude: 7.731, longitude: 81.6747 },
  ampara: { latitude: 7.2975, longitude: 81.682 },
  vavuniya: { latitude: 8.7514, longitude: 80.4971 },
  colombo: { latitude: 6.9271, longitude: 79.8612 },
};

const SORTED_AREA_KEYS = Object.keys(AREA_COORDS).sort((a, b) => b.length - a.length);

export function tryResolveAreaCoordinates(area?: string | null, address?: string | null) {
  const haystack = `${area ?? ''} ${address ?? ''}`.toLowerCase();
  if (!haystack.trim()) return null;
  for (const key of SORTED_AREA_KEYS) {
    if (haystack.includes(key)) {
      return AREA_COORDS[key];
    }
  }
  return null;
}

export function resolveAreaCoordinates(area?: string | null, address?: string | null) {
  return (
    tryResolveAreaCoordinates(area, address) ?? {
      latitude: COLOMBO_REGION.latitude,
      longitude: COLOMBO_REGION.longitude,
    }
  );
}

export function calculateDistanceKm(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const km = 6371 * c;
  return Math.max(0.1, Number(km.toFixed(1)));
}

const SEARCH_STOP_WORDS = new Set(['near', 'me', 'in', 'at', 'the', 'for', 'and', 'pro', 'worker']);

export function matchesSearchQuery(
  rawQuery: string,
  fields: (string | null | undefined)[]
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const normalizedFields = fields.map((f) => (f ?? '').toLowerCase());
  if (normalizedFields.some((f) => f.includes(q))) return true;

  const tokens = q
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !SEARCH_STOP_WORDS.has(t));
  if (tokens.length === 0) return false;

  const combined = normalizedFields.join(' ');
  return tokens.every((token) => combined.includes(token));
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
