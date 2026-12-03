import AsyncStorage from '@react-native-async-storage/async-storage';

export type AppLanguage = 'en' | 'si' | 'ta';

export interface SavedCard {
  id: string;
  brand: 'Visa' | 'Mastercard';
  last4: string;
  nickname: string;
  exp: string;
  isDefault?: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  line: string;
  latitude?: number;
  longitude?: number;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  kind: 'job' | 'chat' | 'promo' | 'system';
}

const LANGUAGE_KEY = 'baas.language';
const CARDS_KEY = 'baas.savedCards';
const ADDRESSES_KEY = 'baas.savedAddresses';
const ACTIVE_ADDRESS_ID_KEY = 'baas.activeAddressId';
const RECENT_CONTACTS_KEY = 'baas.recentContacts';

export const DEFAULT_CARDS: SavedCard[] = [
  { id: 'card-1', brand: 'Visa', last4: '4242', nickname: 'Personal', exp: '08/28' },
  { id: 'card-2', brand: 'Mastercard', last4: '8891', nickname: 'Work', exp: '11/27' },
];

export const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: 'addr-1',
    label: 'Home',
    line: '42 Dharmapala Mawatha, Colombo 07',
    latitude: 6.9125,
    longitude: 79.8636,
  },
  {
    id: 'addr-2',
    label: 'Work',
    line: 'Level 12, World Trade Center, Colombo 01',
    latitude: 6.9325,
    longitude: 79.8438,
  },
  {
    id: 'addr-3',
    label: 'Home 2',
    line: '18 Pedris Road, Colombo 03',
    latitude: 6.9056,
    longitude: 79.8522,
  },
];

export const SAMPLE_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n-1',
    title: 'Saman is 15 minutes away',
    body: 'Your electrician is en route to Dharmapala Mawatha.',
    time: '2 min ago',
    unread: true,
    kind: 'job',
  },
  {
    id: 'n-2',
    title: 'Approval request waiting',
    body: 'MCB breaker materials (LKR 850) need your approval before work starts.',
    time: '18 min ago',
    unread: true,
    kind: 'chat',
  },
  {
    id: 'n-3',
    title: 'Booking confirmed',
    body: 'Dinesh Karunaratne accepted your AC service for Thursday 10:00 AM.',
    time: 'Yesterday',
    unread: false,
    kind: 'job',
  },
  {
    id: 'n-4',
    title: 'Priority boost available',
    body: 'Add + LKR 500 to get a trusted pro dispatched faster today.',
    time: 'Yesterday',
    unread: false,
    kind: 'promo',
  },
];

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getLanguage(): Promise<AppLanguage> {
  const value = await AsyncStorage.getItem(LANGUAGE_KEY);
  if (value === 'si' || value === 'ta') return value;
  return 'en';
}

export async function setLanguage(language: AppLanguage): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_KEY, language);
}

export async function getSavedCards(): Promise<SavedCard[]> {
  return readJson(CARDS_KEY, DEFAULT_CARDS);
}

export async function saveSavedCards(cards: SavedCard[]): Promise<void> {
  await AsyncStorage.setItem(CARDS_KEY, JSON.stringify(cards));
}

export async function getSavedAddresses(): Promise<SavedAddress[]> {
  return readJson(ADDRESSES_KEY, DEFAULT_ADDRESSES);
}

export async function saveSavedAddresses(addresses: SavedAddress[]): Promise<void> {
  await AsyncStorage.setItem(ADDRESSES_KEY, JSON.stringify(addresses));
}

export async function getActiveAddressId(): Promise<string> {
  const val = await AsyncStorage.getItem(ACTIVE_ADDRESS_ID_KEY);
  return val || DEFAULT_ADDRESSES[0].id;
}

export async function saveActiveAddressId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_ADDRESS_ID_KEY, id);
}

export async function getRecentContactIds(): Promise<string[]> {
  return readJson(RECENT_CONTACTS_KEY, []);
}

export async function saveRecentContactIds(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(RECENT_CONTACTS_KEY, JSON.stringify(ids));
}
