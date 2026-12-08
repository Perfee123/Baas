import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { toByteArray } from 'base64-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/expo';
import { isLikelyNetworkError, useNetworkStatus } from '@/components/ui/NetworkStatus';
import { useLanguage } from '@/context/LanguageContext';
import type { TranslationKey } from '@/constants/translations';
import { backendErrorCode, isMissingBackendFeature, isSessionTokenUnavailable } from '@/lib/backendErrors';
import { uploadWorkerPortfolioPhoto } from '@/lib/portfolioStorage';
import { createClerkSupabaseClient } from '@/lib/supabase';
import { saveWorkerExtendedDetails } from '@/lib/workerPrefs';
import type { Profile, WorkerPortfolioItem, WorkerWorkingHours } from '@/types/database';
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
  nicNumber?: string;
  nicFrontUri?: string | null;
  nicBackUri?: string | null;
  homeAddress?: string;
  district?: string;
  workPlaces?: string[];
  workingHours?: WorkerWorkingHours;
  yearsExperience?: string;
  pastWorkPhotos?: string[];
  portfolioItems?: WorkerPortfolioItem[];
  extraRoleSlugs?: string[];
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

async function uploadWorkerNicSide(
  client: ReturnType<typeof createClerkSupabaseClient>,
  profileId: string,
  uri: string,
  side: 'front' | 'back'
): Promise<void> {
  const context = ImageManipulator.manipulate(uri);
  try {
    context.resize({ width: 1600 });
    const image = await context.renderAsync();
    try {
      const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.78, base64: true });
      if (Platform.OS === 'web') URL.revokeObjectURL(jpeg.uri);
      if (!jpeg.base64) throw new Error('NIC image encoding failed');
      const bytes = toByteArray(jpeg.base64);
      if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('NIC image exceeds 5MB limit');
      const { error } = await client.storage
        .from('worker-nic')
        .upload(`${profileId}/${side}.jpg`, bytes.buffer as ArrayBuffer, {
          contentType: 'image/jpeg',
          cacheControl: '0',
          upsert: false,
        });
      if (error) throw error;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

async function uploadWorkerMediaPhotoRaw(
  client: ReturnType<typeof createClerkSupabaseClient>,
  profileId: string,
  uri: string | null | undefined,
  folderName: string
): Promise<string | null> {
  if (!uri) return null;
  if (/^https?:\/\//i.test(uri) || uri.startsWith('data:image/') || uri.startsWith(`${profileId}/`)) {
    return uri;
  }
  try {
    const context = ImageManipulator.manipulate(uri);
    try {
      context.resize({ width: 1200 });
      const image = await context.renderAsync();
      try {
        const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
        if (Platform.OS === 'web') URL.revokeObjectURL(jpeg.uri);
        if (!jpeg.base64) return null;
        const path = `${profileId}/${folderName}-${Date.now()}.jpg`;
        const bytes = toByteArray(jpeg.base64);
        const { error } = await client.storage.from('worker-media').upload(path, bytes.buffer as ArrayBuffer, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
          upsert: true,
        });
        if (!error) return path;
        if (jpeg.base64.length < 350000) {
          return `data:image/jpeg;base64,${jpeg.base64}`;
        }
        return null;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  } catch {
    return null;
  }
}

type HydrationResult =
  | { record: Profile; failure?: undefined }
  | { record: null; failure: TranslationKey };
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
  profileFailure?: TranslationKey;
  canRetryProfile: boolean;
  retryProfile: () => void;
  setRole: (role: BaasRole) => Promise<Profile>;
  saveOnboardingProfile: (input: SaveOnboardingProfileInput) => Promise<void>;
  saveWorkerRegistration: (input: WorkerRegistration) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isTransientProfileError(error: unknown, status?: number): boolean {
  if (isSessionTokenUnavailable(error)) return true;
  const code = backendErrorCode(error);
  if (code === '42501' || status === 401 || status === 403) return false;
  return (status !== undefined && [408, 500, 502, 503, 504].includes(status))
    || ((status === undefined || status === 0) && isLikelyNetworkError(error));
}

function profileFailureMessage(error: unknown, status?: number): TranslationKey {
  if (isMissingBackendFeature(error)) return 'authProfileServiceUnavailable';
  if (error && typeof error === 'object' && 'message' in error && error.message === 'Profile linking is pending') {
    return 'authProfileLinkPending';
  }
  if (status === 401 || isSessionTokenUnavailable(error)) return 'authSessionExpired';
  return 'authRefreshProfileError';
}

async function hydrateProfile(
  client: ReturnType<typeof createClerkSupabaseClient>,
  onNetworkError: () => void,
  isCurrentSession: () => boolean,
): Promise<HydrationResult> {
  for (const delay of [0, 400, 1000]) {
    if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
    if (!isCurrentSession()) return { record: null, failure: 'authSessionExpired' };
    const { data, error, status } = await client.rpc('get_or_create_profile').single().retry(false);
    authDiagnostic('supabase.get_or_create_profile', true, {
      error, status, source: 'supabase',
      outcome: error ? 'failed' : data ? 'profile_returned' : 'no_profile_row',
      mappingExists: !error && data ? true : undefined,
    });
    const record = data as Profile | null;
    if (!error && record && typeof record.id === 'string' && record.id) {
      authDiagnostic('baas.role_and_onboarding', true, {
        mappingExists: true,
        outcome: !record.role_selected ? 'role_required'
          : record.onboarding_completed ? 'onboarding_complete' : 'onboarding_required',
      });
      return { record };
    }
    if (!isTransientProfileError(error, status) || delay === 1000) {
      if (isLikelyNetworkError(error)) onNetworkError();
      return { record: null, failure: profileFailureMessage(error, status) };
    }
  }
  return { record: null, failure: 'authRefreshProfileError' };
}

function profileForScreen(record: Profile, user: ClerkUser): AppProfile {
  // Previously entered contact details can prefill the customer form. All
  // access and completion decisions are made from the database record.
  const metadata = user.unsafeMetadata;
  const fullName = record.full_name ?? (typeof metadata.fullName === 'string' ? metadata.fullName : user.fullName);
  return {
    id: record.id,
    email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses?.[0]?.emailAddress ?? record.email,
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
    isLoaded: isAuthLoaded, isSignedIn: rawSignedIn, sessionId, userId: sessionUserId,
  } = useClerkAuth();
  const { isLoaded: isUserLoaded, user } = useUser();
  const clerk = useClerk();
  const { signOut: clerkSignOut } = clerk;
  const { markOfflineSuspected } = useNetworkStatus();
  const { t } = useLanguage();

  const isSignedIn = Boolean(rawSignedIn);
  const activeSession = isSignedIn ? sessionId : null;
  const client = useMemo(() => createClerkSupabaseClient(async () => {
    const session = clerk.session;
    if (!activeSession || session?.id !== activeSession) return null;
    try {
      const token = await session.getToken();
      return clerk.session?.id === activeSession ? token : null;
    } catch (error) {
      authDiagnostic('clerk.getToken', true, { error, source: 'clerk' });
      return null;
    }
  }), [activeSession, clerk]);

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
        result: hydrateProfile(client, markOfflineSuspected, () => currentSession.current === activeSession)
          .catch((): HydrationResult => ({ record: null, failure: 'authRefreshProfileError' })).then((result) => {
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

  const canRetryProfile = Boolean(activeSession && currentProfile?.failure);
  const retryProfile = useCallback(() => {
    if (canRetryProfile && currentSession.current === activeSession) {
      setAttempt((previous) => previous === attempt ? previous + 1 : previous);
    }
  }, [activeSession, attempt, canRetryProfile]);
  const isLoaded = isAuthLoaded && (!isSignedIn || isUserLoaded);
  const hasMissingClerkUser = isSignedIn && isAuthLoaded && isUserLoaded && (!sessionUser || !activeSession);
  const clerkEmail =
    sessionUser?.primaryEmailAddress?.emailAddress ??
    sessionUser?.emailAddresses?.[0]?.emailAddress ??
    null;
  const syncedEmailRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeSession || !currentProfile?.record || !clerkEmail) return;
    const normalized = clerkEmail.trim().toLowerCase();
    const recordEmail = (currentProfile.record.email ?? '').trim().toLowerCase();
    const syncKey = `${currentProfile.record.id}:${normalized}`;
    if (!normalized || recordEmail === normalized || syncedEmailRef.current === syncKey) return;
    syncedEmailRef.current = syncKey;
    void client.rpc('sync_my_profile_email', { profile_email: normalized }).retry(false).then(({ error }) => {
      if (error) {
        if (!isMissingBackendFeature(error)) {
          syncedEmailRef.current = null;
        }
        return;
      }
      setLoadedProfile((prev) =>
        prev && prev.session === activeSession && prev.record
          ? { ...prev, record: { ...prev.record, email: normalized } }
          : prev
      );
    });
  }, [activeSession, clerkEmail, client, currentProfile?.record]);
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
    if (role === 'worker' && isMissingBackendFeature(error)) throw new Error(t('workerRegistrationUnavailable'));
    if (error || !record || !matchesProfile || currentSession.current !== activeSession) {
      throw new Error(t('authSaveRoleError'));
    }
    setLoadedProfile({ session: activeSession, attempt, record });
    return record;
  }, [activeSession, attempt, client, currentProfile?.record?.id, t]);

  const saveOnboardingProfile = useCallback(async ({
    fullName, phone, homeAddress, avatarUri,
  }: SaveOnboardingProfileInput) => {
    if (!activeSession || !sessionUser || profile?.role !== 'customer' || currentSession.current !== activeSession) {
      throw new Error(t('authSessionExpired'));
    }

    if (avatarUri && avatarUri !== profile?.avatarUrl && avatarUri !== sessionUser.imageUrl) {
      await uploadProfileAvatar(sessionUser, avatarUri);
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    if (clerkEmail) {
      await client.rpc('sync_my_profile_email', { profile_email: clerkEmail.trim().toLowerCase() }).retry(false).then(() => undefined, () => undefined);
    }

    const { data, error } = await client.rpc('save_customer_profile', {
      profile_name: fullName.trim(),
      profile_phone: phone.trim(),
      profile_address: homeAddress.trim(),
    }).single().retry(false);
    const record = data as Profile | null;
    if (isMissingBackendFeature(error)) throw new Error(t('authProfileServiceUnavailable'));
    if (error || record?.id !== profile.id || record.role !== 'customer' || !record.onboarding_completed) {
      throw new Error(t('authSaveProfileError'));
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    setLoadedProfile({ session: activeSession, attempt, record });
  }, [activeSession, attempt, clerkEmail, client, profile, sessionUser, t]);

  const signOut = useCallback(async () => {
    try {
      await clerkSignOut();
    } catch {
      throw new Error(t('authSignOutError'));
    }
  }, [clerkSignOut, t]);

  const saveWorkerRegistration = useCallback(async (input: WorkerRegistration) => {
    if (!activeSession || !sessionUser || profile?.role !== 'worker' || currentSession.current !== activeSession) {
      throw new Error(t('authSessionExpired'));
    }
    if (input.avatarUri && input.avatarUri !== profile.avatarUrl && input.avatarUri !== sessionUser.imageUrl) {
      const { error } = await client.rpc('get_my_worker_profile').retry(false);
      if (isMissingBackendFeature(error)) throw new Error(t('workerRegistrationUnavailable'));
      if (error || currentSession.current !== activeSession) throw new Error(t('authSaveProfileError'));
      await uploadProfileAvatar(sessionUser, input.avatarUri);
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    if (!profile.onboardingCompleted && (input.nicFrontUri || input.nicBackUri)) {
      const { data: nicStatus, error: nicStatusError } = await client.rpc('get_my_worker_nic_status').retry(false);
      if (nicStatusError && !isMissingBackendFeature(nicStatusError)) {
        throw new Error(t('authSaveProfileError'));
      }
      if (!nicStatusError && nicStatus && typeof nicStatus.front === 'boolean' && typeof nicStatus.back === 'boolean') {
        const sides: { side: 'front' | 'back'; uri?: string | null; uploaded: boolean }[] = [
          { side: 'front', uri: input.nicFrontUri, uploaded: nicStatus.front },
          { side: 'back', uri: input.nicBackUri, uploaded: nicStatus.back },
        ];
        for (const item of sides) {
          if (item.uploaded || !item.uri) continue;
          try {
            await uploadWorkerNicSide(client, profile.id, item.uri, item.side);
          } catch {
            throw new Error(t('workerNicUploadFailed'));
          }
        }
      }
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    if (clerkEmail) {
      await client.rpc('sync_my_profile_email', { profile_email: clerkEmail.trim().toLowerCase() }).retry(false).then(() => undefined, () => undefined);
    }
    const image = sessionUser.hasImage ? sessionUser.imageUrl : null;
    const { data, error } = await client.rpc('save_worker_registration', {
      profile_name: input.fullName, profile_phone: input.phone, work_area: input.workArea,
      hourly_rate: input.hourlyRate, biography: input.bio, category_ids: input.categoryIds,
      clerk_avatar: image?.startsWith('https://img.clerk.com/') ? image : null,
    }).single().retry(false);
    const record = data as Profile | null;
    if (isMissingBackendFeature(error)) throw new Error(t('workerRegistrationUnavailable'));
    if (error || record?.id !== profile.id || record.role !== 'worker' || !record.onboarding_completed) {
      throw new Error(t('authSaveProfileError'));
    }
    if (currentSession.current !== activeSession) throw new Error(t('authSessionExpired'));
    if (input.nicNumber && input.homeAddress) {
      const sourceItems: WorkerPortfolioItem[] =
        input.portfolioItems && input.portfolioItems.length > 0
          ? input.portfolioItems
          : (input.pastWorkPhotos ?? []).map((url) => ({ url, title: '', description: '' }));
      const extendedDetails = {
        nicNumber: input.nicNumber,
        nicFrontUri: input.nicFrontUri ?? null,
        nicBackUri: input.nicBackUri ?? null,
        homeAddress: input.homeAddress,
        district: input.district,
        workPlaces: input.workPlaces ?? [input.workArea],
        workingHours: input.workingHours ?? {
          monFri: { enabled: true, start: '08:00 AM', end: '06:00 PM' },
          saturday: { enabled: true, start: '08:00 AM', end: '05:00 PM' },
          sunday: { enabled: false, start: '09:00 AM', end: '02:00 PM' },
        },
        yearsExperience: input.yearsExperience ?? '',
        pastWorkPhotos: sourceItems.map((item) => item.url),
        portfolioItems: sourceItems,
        extraRoleSlugs: input.extraRoleSlugs ?? [],
      };
      const [uploadedFront, uploadedBack, ...uploadedPortfolio] = await Promise.all([
        uploadWorkerMediaPhotoRaw(client, profile.id, extendedDetails.nicFrontUri, 'nic-front'),
        uploadWorkerMediaPhotoRaw(client, profile.id, extendedDetails.nicBackUri, 'nic-back'),
        ...sourceItems.map(async (item, idx) => {
          const uploadedUrl = await uploadWorkerPortfolioPhoto(client, profile.id, item.url, `portfolio-${idx}`);
          return uploadedUrl
            ? {
                url: uploadedUrl,
                title: (item.title ?? '').trim() || undefined,
                description: item.description.trim(),
              }
            : null;
        }),
      ]);
      const uploadedItems = uploadedPortfolio.filter(
        (u): u is { url: string; title: string | undefined; description: string } => Boolean(u)
      );
      const portfolioPayload = uploadedItems.map((item) => item.url);
      await saveWorkerExtendedDetails(profile.id, {
        ...extendedDetails,
        pastWorkPhotos: portfolioPayload,
        portfolioItems: uploadedItems,
      });

      const { error: extError } = await client.rpc('save_worker_extended_profile', {
        nic: extendedDetails.nicNumber,
        private_address: extendedDetails.homeAddress,
        places: extendedDetails.workPlaces,
        hours: extendedDetails.workingHours,
        experience: extendedDetails.yearsExperience,
        portfolio: portfolioPayload,
        nic_front: uploadedFront,
        nic_back: uploadedBack,
        portfolio_meta: uploadedItems,
      }).retry(false);
      if (extError && !isMissingBackendFeature(extError)) {
        throw new Error(t('authSaveProfileError'));
      }
      if (extError && isMissingBackendFeature(extError)) {
        const { error: fallback8Err } = await client.rpc('save_worker_extended_profile', {
          nic: extendedDetails.nicNumber,
          private_address: extendedDetails.homeAddress,
          places: extendedDetails.workPlaces,
          hours: extendedDetails.workingHours,
          experience: extendedDetails.yearsExperience,
          portfolio: portfolioPayload,
          nic_front: uploadedFront,
          nic_back: uploadedBack,
        }).retry(false);
        if (fallback8Err && isMissingBackendFeature(fallback8Err)) {
          await client.rpc('save_worker_extended_profile', {
            nic: extendedDetails.nicNumber,
            private_address: extendedDetails.homeAddress,
            places: extendedDetails.workPlaces,
            hours: extendedDetails.workingHours,
            experience: extendedDetails.yearsExperience,
            portfolio: portfolioPayload,
          }).retry(false);
        }
      }
    }
    setLoadedProfile({ session: activeSession, attempt, record });
  }, [activeSession, attempt, clerkEmail, client, profile, sessionUser, t]);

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
      profileFailure: hasMissingClerkUser ? 'authSessionExpired' : currentProfile?.failure,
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
