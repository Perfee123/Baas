import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { COLOMBO_REGION } from '@/constants/theme';

export interface DetectedLocationResult {
  address: string;
  latitude: number;
  longitude: number;
  hint?: string;
}

const KNOWN_SRI_LANKA_AREAS = [
  { label: '42 Dharmapala Mawatha, Colombo 07, Sri Lanka', lat: 6.9125, lng: 79.8636 },
  { label: '188 Galle Road, Kollupitiya, Colombo 03, Sri Lanka', lat: 6.9056, lng: 79.8522 },
  { label: '104 High Level Road, Nugegoda, Sri Lanka', lat: 6.8728, lng: 79.8898 },
  { label: '29 Station Road, Dehiwala, Sri Lanka', lat: 6.8511, lng: 79.8659 },
  { label: '55 Parliament Road, Rajagiriya, Sri Lanka', lat: 6.9087, lng: 79.8952 },
  { label: '12 Pannipitiya Road, Battaramulla, Sri Lanka', lat: 6.8982, lng: 79.9182 },
];

function findNearestKnownArea(lat: number, lng: number): string {
  let best = KNOWN_SRI_LANKA_AREAS[0];
  let bestDist = Infinity;
  for (const area of KNOWN_SRI_LANKA_AREAS) {
    const d = Math.hypot(area.lat - lat, area.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = area;
    }
  }
  return best.label;
}

export async function reverseLookupCoordinates(
  latitude: number,
  longitude: number
): Promise<string> {
  if (Platform.OS !== 'web') {
    try {
      const geo = await Location.reverseGeocodeAsync({ latitude, longitude });
      const place = geo[0];
      if (place) {
        const formatted = [
          place.streetNumber,
          place.street || place.name,
          place.district || place.subregion || place.city,
          place.country || 'Sri Lanka',
        ]
          .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
          .join(', ');
        if (formatted) return formatted;
      }
    } catch {
      // Fall through to Nominatim / local lookup
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        address?: {
          house_number?: string;
          road?: string;
          suburb?: string;
          city?: string;
          town?: string;
          country?: string;
        };
        display_name?: string;
      };
      if (data.address) {
        const parts = [
          data.address.house_number,
          data.address.road,
          data.address.suburb || data.address.city || data.address.town,
          data.address.country || 'Sri Lanka',
        ].filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx);
        if (parts.length >= 2) return parts.join(', ');
      }
      if (data.display_name) {
        return data.display_name.split(',').slice(0, 3).join(',').trim();
      }
    }
  } catch {
    // Fall through to nearest area
  }

  return `${findNearestKnownArea(latitude, longitude)} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
}

/**
 * Reliable GPS + reverse geocoding detection across native & web.
 */
export async function detectCurrentDeviceLocation(): Promise<{
  result?: DetectedLocationResult;
  error?: string;
}> {
  try {
    if (Platform.OS !== 'web') {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        return {
          error: 'Location services are off. Tap on the map below or enter your address.',
        };
      }
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        error: 'Location permission denied. Tap on the map below or type your address.',
      };
    }

    const lastKnown =
      Platform.OS !== 'web' ? await Location.getLastKnownPositionAsync() : null;
    const position =
      lastKnown ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GPS_TIMEOUT')), 7000)
        ),
      ]));

    const latitude = position.coords.latitude || COLOMBO_REGION.latitude;
    const longitude = position.coords.longitude || COLOMBO_REGION.longitude;
    const address = await reverseLookupCoordinates(latitude, longitude);

    return {
      result: {
        address,
        latitude,
        longitude,
        hint: 'Location detected. Tap map pin to fine-tune if needed.',
      },
    };
  } catch {
    return {
      error: 'Could not lock GPS signal right now. Tap anywhere on the map or enter your address.',
    };
  }
}
