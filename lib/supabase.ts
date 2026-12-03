import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!rawSupabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_KEY in environment configuration.'
  );
}

const parsedUrl = new URL(rawSupabaseUrl);
if (parsedUrl.protocol !== 'https:') {
  throw new Error('Supabase URL must use HTTPS for secure transport.');
}
const supabaseUrl = rawSupabaseUrl;

const CHUNK_SIZE = 1800;

async function secureGetChunked(key: string): Promise<string | null> {
  const countRaw = await SecureStore.getItemAsync(`${key}.__chunks`);
  if (!countRaw) {
    return SecureStore.getItemAsync(key);
  }
  const count = Number(countRaw);
  if (!Number.isFinite(count) || count <= 0) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part = await SecureStore.getItemAsync(`${key}.__chunk_${i}`);
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function secureDeleteChunked(key: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(`${key}.__chunks`);
  if (countRaw) {
    const count = Number(countRaw);
    if (Number.isFinite(count) && count > 0) {
      await Promise.all(
        Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${key}.__chunk_${i}`))
      );
    }
    await SecureStore.deleteItemAsync(`${key}.__chunks`);
  }
  await SecureStore.deleteItemAsync(key);
}

async function secureSetChunked(key: string, value: string): Promise<void> {
  await secureDeleteChunked(key);
  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  await Promise.all(
    chunks.map((chunk, i) => SecureStore.setItemAsync(`${key}.__chunk_${i}`, chunk))
  );
  await SecureStore.setItemAsync(`${key}.__chunks`, String(chunks.length));
}

const secureStorage: SupportedStorage = {
  getItem: async (key: string) => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return null;
      return window.localStorage.getItem(key);
    }
    return secureGetChunked(key);
  },
  setItem: async (key: string, value: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, value);
      }
      return;
    }
    await secureSetChunked(key, value);
  },
  removeItem: async (key: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
      }
      return;
    }
    await secureDeleteChunked(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
