import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/expo';
import { isLikelyNetworkError, useNetworkStatus } from '@/components/ui/NetworkStatus';
import { useLanguage } from '@/context/LanguageContext';
import { createClerkSupabaseClient } from '@/lib/supabase';
import type { Profile } from '@/types/database';
import { authDiagnostic } from '@/utils/authDiagnostics';

export type BaasRole = 'customer' | 'worker';

interface AppProfile {
  id: string;
  email: string | null;
  fullName: string | null;
  full_name: string | null;
  phone: string | null;
  homeAddress: string | null;
  avatarUrl: string | null;
  role: Profile['role'];
  roleSelected: boolean;
  onboardingCompleted: boolean;
  canReturnToCustomer: boolean;
  hasWorkerOnboarding: boolean;
}

interface SaveOnboardingProfileInput {
  fullName: string;
  phone: string;
  homeAddress: string;
  avatarUri?: string | null;
}

type WorkerRegistration = Omit<SaveOnboardingProfileInput, 'homeAddress'> & {
  workArea: string;
  hourlyRate: number;
  bio: string;
  categoryIds: string[];
};

type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>;
async function uploadProfileAvatar(sessionUser: ClerkUser, avatarUri: string) {
  if (Platform.OS === 'web') {
    await sessionUser.setProfileImage({ file: await (await fetch(avatarUri)).blob() });
  } else {
    const extension = avatarUri.split('.').pop()?.toLowerCase();
    const ext = extension === 'png' || extension === 'webp' ? extension : 'jpg';
    await sessionUser.setProfileImage({
      file: { uri: avatarUri, type: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext, name: 'avatar.' + ext } as unknown as File,
    });
  }
  try {
    await sessionUser.reload();
    authDiagnostic('clerk.user_reload', true);
  } catch (error) {
    authDiagnostic('clerk.user_reload', true, { error, source: 'clerk' });
    throw error;
  }
}

type HydrationResult =
  | { record: Profile; retryable: false }
  | { record: null; retryable: boolean };
type HydrationRequest = {
  attempt: number;
  pending: boolean;
  result: Promise<HydrationResult>;
};

interface AuthContextValue {
  user: ClerkUser | null;
  profile: AppProfile | null;
  client: ReturnType<typeof createClerkSupabaseClient>;
  sessionId: string | null | undefined;
  isLoaded: boolean;
  isSignedIn: boolean;
  isLoading: boolean;
  isProfileLoading: boolean;
  profileLoadFailed: boolean;
  canRetryProfile: boolean;
  retryProfile: () => void;
  setRole: (role: BaasRole) => Promise<Profile>;
  saveOnboardingProfile: (input: SaveOnboardingProfileInput) => Promise<void>;
  saveWorkerRegistration: (input: WorkerRegistration) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isTransientProfileError(error: unknown, status?: number): boolean {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === '42501' || status === 401 || status === 403) return false;
  return (status !== undefined && [408, 500, 502, 503, 504].includes(status))
    || ((status === undefined || status === 0) && isLikelyNetworkError(error));
}

async function hydrateProfile(
  client: ReturnType<typeof createClerkSupabaseClient>,
  onNetworkError: () => void
): Promise<HydrationResult> {
  try {
    const { data, error, status } = await client.rpc('get_or_create_profile').single().retry(false);
    authDiagnostic('supabase.get_or_create_profile', true, {
      error, status, source: 'supabase',
      outcome: error ? 'failed' : data ? 'profile_returned' : 'no_profile_row',
      mappingExists: !error && data ? true : undefined,
    });
    if (!error && data) {
      const record = data as Profile;
      authDiagnostic('baas.role_and_onboarding', true, {
        mappingExists: true,
        outcome: !record.role_selected ? 'role_required'
          : record.onboarding_completed ? 'onboarding_complete' : 'onboarding_required',
      });
      return { record, retryable: false };
    }
    const retryable = isTransientProfileError(error, status);
    if (retryable && status === 0) onNetworkError();
    return { record: null, retryable };
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
      ? error.status : undefined;
    authDiagnostic('baas.profile_hydration', true, { error, status, source: 'supabase' });
    const retryable = isTransientProfileError(error, status);
    if (retryable && isLikelyNetworkError(error)) onNetworkError();
    return { record: null, retryable };
  }
}

function profileForScreen(record: Profile, user: ClerkUser): AppProfile {
  // Previously entered contact details can prefill the customer form. All
  // access and completion decisions are made from the database record.
  const metadata = user.unsafeMetadata;
  const fullName = record.full_name ?? (typeof metadata.fullName === 'string' ? metadata.fullName : user.fullName);
  return {
    id: record.id,
    email: user.primaryEmailAddress?.emailAddress ?? record.email,
    fullName,
    full_name: fullName,
    phone: record.phone ?? (typeof metadata.phone === 'string' ? metadata.phone : user.primaryPhoneNumber?.phoneNumber ?? null),
    homeAddress: record.home_address ?? (typeof metadata.homeAddress === 'string' ? metadata.homeAddress : null),
    avatarUrl: user.hasImage ? user.imageUrl : record.avatar_url,
    role: record.role,
    roleSelected: record.role_selected,
    onboardingCompleted: record.onboarding_completed,
    canReturnToCustomer: record.customer_onboarding_retained === true,
    hasWorkerOnboarding: record.worker_onboarding_retained === true,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const {
    isLoaded: isAuthLoaded, isSignedIn: rawSignedIn, sessionId, userId: sessionUserId, getToken,
  } = useClerkAuth();
  const { isLoaded: isUserLoaded, user } = useUser();
  const clerk = useClerk();
  const { signOut: clerkSignOut } = clerk;
  const { markOfflineSuspected } = useNetworkStatus();
  const { t } = useLanguage();

  const isSignedIn = Boolean(rawSignedIn);
  const activeSession = isSignedIn ? sessionId : null;
  const tokenSource = useRef({ clerk, getToken });
  // Clerk Expo can return a new getToken wrapper on every render.
  useEffect(() => {
    tokenSource.current = { clerk, getToken };
  }, [clerk, getToken]);

  const client = useMemo(() => createClerkSupabaseClient(async () => {
    if (!activeSession) return null;
    const { clerk, getToken } = tokenSource.current;
    if (clerk.session?.id !== activeSession) {
      authDiagnostic('clerk.getToken', true, { outcome: 'session_mismatch_before_token' });
      return null;
    }
    try {
      const token = await getToken();
      const sessionMatches = clerk.session?.id === activeSession;
      authDiagnostic('clerk.getToken', true, {
        outcome: !sessionMatches ? 'session_changed' : token ? 'token_available' : 'no_token',
      });
      return sessionMatches ? token : null;
    } catch (error) {
      authDiagnostic('clerk.getToken', true, { error, source: 'clerk' });
      throw error;
    }
  }), [activeSession]);

  const [attempt, setAttempt] = useState(0);
  const [loadedProfile, setLoadedProfile] = useState<(HydrationResult & {
    session: string;
    attempt: number;
  }) | null>(null);
  const requests = useRef(new Map<string, HydrationRequest>());
  const currentSession = useRef(activeSession);
  const currentProfile = loadedProfile && loadedProfile.session === activeSession
    && loadedProfile.attempt === attempt ? loadedProfile : null;
  const sessionUser = user?.id === sessionUserId ? user : null;
  const userId = sessionUser?.id;

  useEffect(() => {
    currentSession.current = activeSession;
    requests.current.forEach((request, session) => {
      if (session !== activeSession && !request.pending) requests.current.delete(session);
    });
    setLoadedProfile((previous) => previous?.session === activeSession ? previous : null);
  }, [activeSession]);

  useEffect(() => {
    if (!activeSession || !userId) return;
    let active = true;
    let request = requests.current.get(activeSession);
    if (!request || (!request.pending && request.attempt !== attempt)) {
      const hydration: HydrationRequest = {
        attempt,
        pending: true,
        result: hydrateProfile(client, markOfflineSuspected).then((result) => {
          hydration.pending = false;
          if (currentSession.current !== activeSession && requests.current.get(activeSession) === hydration) {
            requests.current.delete(activeSession);
          }
          return result;
        }),
      };
      requests.current.set(activeSession, hydration);
      request = hydration;
    }
    void request.result.then((result) => {
      if (active && currentSession.current === activeSession) {
        setLoadedProfile((previous) => previous?.session === activeSession && previous.attempt === attempt
          ? previous : { session: activeSession, attempt, ...result });
      }
    });
    return () => { active = false; };
  }, [activeSession, userId, attempt, client, markOfflineSuspected]);

  const canRetryProfile = currentProfile?.retryable === true;
  const retryProfile = useCallback(() => {
    if (canRetryProfile && currentSession.current === activeSession) {
      setAttempt((previous) => previous === attempt ? previous + 1 : previous);
    }
  }, [activeSession, attempt, canRetryProfile]);
  const isLoaded = isAuthLoaded && (!isSignedIn || isUserLoaded);
  const hasMissingClerkUser = isSignedIn && isUserLoaded && (!user?.id || !sessionUserId || !activeSession);
  useEffect(() => {
    if (!isLoaded) return;
    authDiagnostic('clerk.user_hydration', Boolean(activeSession), {
      outcome: hasMissingClerkUser ? 'user_or_session_missing' : isSignedIn ? 'signed_in' : 'signed_out',
    });
  }, [isLoaded, activeSession, hasMissingClerkUser, isSignedIn]);
  const profile = sessionUser && currentProfile?.record
    ? profileForScreen(currentProfile.record, sessionUser) : null;

  const setRole = useCallback(async (role: BaasRole) => {
    const rpc = role === 'worker' ? 'choose_worker_role' : 'choose_customer_role';
    const operation = `supabase.${rpc}`;
    const profileId = currentProfile?.record?.id;
    if (!activeSession || !profileId || currentSession.current !== activeSession) {
      authDiagnostic(operation, Boolean(activeSession), { outcome: 'no_current_profile' });
      throw new Error(t('authSaveRoleError'));
    }
    const { data, error, status } = await client.rpc(rpc).single().retry(false);
    const record = data as Profile | null;
    const matchesProfile = record?.id === profileId && record.role === role && record.role_selected;
    authDiagnostic(operation, true, {
      error, status, source: 'supabase', responseMessage: error?.message,
      outcome: error ? 'failed' : matchesProfile ? 'role_saved' : 'unexpected_profile_response',
      mappingExists: true,
    });
    if (error || !record || !matchesProfile || currentSession.current !== activeSession) {
      throw new Error(t('authSaveRoleError'));
    }
    setLoadedProfile({ session: activeSession, attempt, record, retryable: false });
    return record;
  }, [activeSession, attempt, client, currentProfile?.record?.id, t]);

  const saveOnboardingProfile = useCallback(async ({
    fullName, phone, homeAddress, avatarUri,
  }: SaveOnboardingProfileInput) => {
    if (!activeSession || !sessionUser) throw new Error(t('authSessionExpired'));

    if (avatarUri && avatarUri !== profile?.avatarUrl && avatarUri !== sessionUser.imageUrl) {
      await uploadProfileAvatar(sessionUser, avatarUri);
    }

    const { data, error } = await client.rpc('save_customer_profile', {
      profile_name: fullName.trim(),
      profile_phone: phone.trim(),
      profile_address: homeAddress.trim(),
    }).single();
    if (error || !data) throw new Error(t('authSaveProfileError'));
    if (currentSession.current === activeSession) {
      setLoadedProfile({ session: activeSession, attempt, record: data as Profile, retryable: false });
    }
  }, [activeSession, attempt, client, profile?.avatarUrl, sessionUser, t]);

  const signOut = useCallback(async () => {
    try {
      await clerkSignOut();
    } catch {
      throw new Error(t('authSignOutError'));
    }
  }, [clerkSignOut, t]);

  const saveWorkerRegistration = useCallback(async (input: WorkerRegistration) => {
    if (!activeSession || !sessionUser || profile?.role !== 'worker') throw new Error(t('authSessionExpired'));
    if (input.avatarUri && input.avatarUri !== profile.avatarUrl && input.avatarUri !== sessionUser.imageUrl) {
      await uploadProfileAvatar(sessionUser, input.avatarUri);
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    const image = sessionUser.hasImage ? sessionUser.imageUrl : null;
    const { data, error } = await client.rpc('save_worker_registration', {
      profile_name: input.fullName, profile_phone: input.phone, work_area: input.workArea,
      hourly_rate: input.hourlyRate, biography: input.bio, category_ids: input.categoryIds,
      clerk_avatar: image?.startsWith('https://img.clerk.com/') ? image : null,
    }).single();
    if (error || !data) throw new Error(t('authSaveProfileError'));
    if (currentSession.current === activeSession) {
      setLoadedProfile({ session: activeSession, attempt, record: data as Profile, retryable: false });
    }
  }, [activeSession, attempt, client, profile?.avatarUrl, profile?.role, sessionUser, t]);

  return (
    <AuthContext.Provider value={{
      user: isSignedIn ? sessionUser ?? null : null,
      profile,
      client,
      sessionId: activeSession,
      isLoaded,
      isSignedIn,
      isLoading: !isLoaded,
      isProfileLoading: isSignedIn && !hasMissingClerkUser && !currentProfile,
      profileLoadFailed: hasMissingClerkUser || (isSignedIn && Boolean(currentProfile && !currentProfile.record)),
      canRetryProfile,
      retryProfile,
      setRole,
      saveOnboardingProfile,
      saveWorkerRegistration,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside an AuthProvider.');
  return ctx;
}
