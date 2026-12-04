import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { SessionTokenUnavailable } from './backendErrors';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_KEY.');
}

if (new URL(supabaseUrl).protocol !== 'https:') {
  throw new Error('Supabase URL must use HTTPS.');
}

if (!supabaseKey.startsWith('sb_publishable_')) {
  throw new Error('Use a Supabase publishable key in the mobile app.');
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

export function createClerkSupabaseClient(getToken: () => Promise<string | null>) {
  return createClient(supabaseUrl!, supabaseKey!, {
    accessToken: getToken,
    global: {
      fetch: (input, init) => {
        // Supabase falls back to the publishable key while Clerk restores a session.
        // The session-scoped client must not send that anonymous request.
        const authorization = new Headers(init?.headers).get('Authorization');
        if (!authorization?.startsWith('Bearer ') || authorization === `Bearer ${supabaseKey}`) {
          throw new SessionTokenUnavailable();
        }
        return globalThis.fetch(input, init);
      },
    },
  });
}
