import AsyncStorage from '@react-native-async-storage/async-storage';
import { accountStorageKey } from '@/lib/customerPrefs';
import type { WorkerPortfolioItem, WorkerWorkingHours } from '@/types/database';

export interface WorkerExtendedDetails {
  nicNumber: string;
  nicFrontUri: string | null;
  nicBackUri: string | null;
  homeAddress: string;
  district?: string;
  workPlaces: string[];
  workingHours: WorkerWorkingHours;
  yearsExperience: string;
  pastWorkPhotos: string[];
  portfolioItems?: WorkerPortfolioItem[];
  extraRoleSlugs?: string[];
}

export const DEFAULT_WORKER_HOURS: WorkerWorkingHours = {
  monFri: { enabled: true, start: '08:00 AM', end: '06:00 PM' },
  saturday: { enabled: true, start: '08:00 AM', end: '05:00 PM' },
  sunday: { enabled: false, start: '09:00 AM', end: '02:00 PM' },
};

export const WORKER_HOURS_PRESETS: {
  id: 'standard' | 'extended' | 'weekdays';
  schedule: WorkerWorkingHours;
}[] = [
  {
    id: 'standard',
    schedule: DEFAULT_WORKER_HOURS,
  },
  {
    id: 'extended',
    schedule: {
      monFri: { enabled: true, start: '06:00 AM', end: '10:00 PM' },
      saturday: { enabled: true, start: '06:00 AM', end: '10:00 PM' },
      sunday: { enabled: true, start: '07:00 AM', end: '08:00 PM' },
    },
  },
  {
    id: 'weekdays',
    schedule: {
      monFri: { enabled: true, start: '08:00 AM', end: '05:00 PM' },
      saturday: { enabled: false, start: '08:00 AM', end: '01:00 PM' },
      sunday: { enabled: false, start: '09:00 AM', end: '02:00 PM' },
    },
  },
];

const WORKER_EXTENDED_KEY = 'workerExtendedProfile';

export async function getWorkerExtendedDetails(
  profileId: string
): Promise<WorkerExtendedDetails | null> {
  try {
    const raw = await AsyncStorage.getItem(accountStorageKey(profileId, WORKER_EXTENDED_KEY));
    if (!raw) return null;
    return JSON.parse(raw) as WorkerExtendedDetails;
  } catch {
    return null;
  }
}

export async function saveWorkerExtendedDetails(
  profileId: string,
  details: WorkerExtendedDetails
): Promise<void> {
  await AsyncStorage.setItem(
    accountStorageKey(profileId, WORKER_EXTENDED_KEY),
    JSON.stringify(details)
  );
}
