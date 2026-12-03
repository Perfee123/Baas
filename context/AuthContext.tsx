import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/expo';
import { isLikelyNetworkError, useNetworkStatus } from '@/components/ui/NetworkStatus';
import { useLanguage } from '@/context/LanguageContext';

export type BaasRole = 'customer' | 'worker';

export interface BaasUnsafeMetadata {
  role?: BaasRole;
  fullName?: string;
  phone?: string;
  homeAddress?: string;
  onboardingCompleted?: boolean;
}

export interface AppProfile {
  id: string;
  email: string | null;
  fullName: string | null;
  full_name: string | null;
  phone: string | null;
  homeAddress: string | null;
  home_address: string | null;
  avatarUrl: string | null;
  avatar_url: string | null;
  role: BaasRole | null;
  roleSelected: boolean;
  onboardingCompleted: boolean;
  onboarding_completed: boolean;
}

export interface SaveOnboardingProfileInput {
  fullName: string;
  phone: string;
  homeAddress: string;
  avatarUri?: string | null;
  role?: BaasRole;
}

type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>;

interface AuthContextValue {
  user: ClerkUser | null;
  profile: AppProfile | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  isLoading: boolean;
  isProfileLoading: boolean;
  getToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  setRole: (role: BaasRole) => Promise<void>;
  saveOnboardingProfile: (input: SaveOnboardingProfileInput) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function buildProfileFromUser(user: ClerkUser): AppProfile {
  const meta = (user.unsafeMetadata ?? {}) as BaasUnsafeMetadata;
  const role: BaasRole | null =
    meta.role === 'worker' ? 'worker' : meta.role === 'customer' ? 'customer' : null;
  const roleSelected = role === 'customer' || role === 'worker';

  const nameFromClerk = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  const fullName =
    typeof meta.fullName === 'string' && meta.fullName.trim().length > 0
      ? meta.fullName.trim()
      : nameFromClerk.length > 0
        ? nameFromClerk
        : user.fullName?.trim() || null;

  const phone =
    typeof meta.phone === 'string' && meta.phone.trim().length > 0
      ? meta.phone.trim()
      : user.primaryPhoneNumber?.phoneNumber ?? null;

  const homeAddress =
    typeof meta.homeAddress === 'string' && meta.homeAddress.trim().length > 0
      ? meta.homeAddress.trim()
      : null;

  const email =
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    null;

  const avatarUrl = user.hasImage && user.imageUrl ? user.imageUrl : null;
  const onboardingCompleted = Boolean(
    meta.onboardingCompleted && fullName && phone && homeAddress
  );

  return {
    id: user.id,
    email,
    fullName,
    full_name: fullName,
    phone,
    homeAddress,
    home_address: homeAddress,
    avatarUrl,
    avatar_url: avatarUrl,
    role,
    roleSelected,
    onboardingCompleted,
    onboarding_completed: onboardingCompleted,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded: isAuthLoaded, isSignedIn: rawSignedIn, getToken } = useClerkAuth();
  const { isLoaded: isUserLoaded, user } = useUser();
  const { signOut: clerkSignOut } = useClerk();
  const { isOffline, markOfflineSuspected } = useNetworkStatus();
  const { t } = useLanguage();

  const isSignedIn = Boolean(rawSignedIn);
  const [hasBootSettled, setHasBootSettled] = useState(false);

  const readyForBoot = isAuthLoaded && (!isSignedIn || (isUserLoaded && Boolean(user)));

  useEffect(() => {
    if (readyForBoot && !hasBootSettled) {
      setHasBootSettled(true);
    }
  }, [hasBootSettled, readyForBoot]);

  // Safety fallback so initial boot never hangs indefinitely if Clerk reports loaded without a user object.
  useEffect(() => {
    if (hasBootSettled || !isAuthLoaded || !isUserLoaded) return;
    const timer = setTimeout(() => {
      setHasBootSettled(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, [hasBootSettled, isAuthLoaded, isUserLoaded]);

  const isLoaded = hasBootSettled;
  const isLoading = !hasBootSettled;
  const isProfileLoading = isSignedIn && (!isUserLoaded || !user);

  const normalizeAuthError = useCallback(
    (err: unknown, fallbackMessage: string): Error => {
      if (isOffline || isLikelyNetworkError(err)) {
        markOfflineSuspected();
        return new Error(t('noInternetError'));
      }
      if (err instanceof Error) return err;
      return new Error(fallbackMessage);
    },
    [isOffline, markOfflineSuspected, t]
  );

  const profile = useMemo(() => {
    if (!isSignedIn || !user) return null;
    return buildProfileFromUser(user);
  }, [isSignedIn, user]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      await user.reload();
    } catch (err) {
      throw normalizeAuthError(err, t('authRefreshProfileError'));
    }
  }, [normalizeAuthError, t, user]);

  const setRole = useCallback(
    async (role: BaasRole) => {
      if (!user) {
        throw new Error(t('authNoSession'));
      }
      try {
        await user.updateMetadata({
          unsafeMetadata: {
            role,
          },
        });
        await user.reload();
      } catch (err) {
        throw normalizeAuthError(err, t('authSaveRoleError'));
      }
    },
    [normalizeAuthError, t, user]
  );

  const saveOnboardingProfile = useCallback(
    async ({ fullName, phone, homeAddress, avatarUri, role }: SaveOnboardingProfileInput) => {
      if (!user) {
        throw new Error(t('authSessionExpired'));
      }

      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();
      const cleanAddress = homeAddress.trim();

      try {
        if (avatarUri && avatarUri !== user.imageUrl) {
          if (Platform.OS === 'web') {
            const response = await fetch(avatarUri);
            const blob = await response.blob();
            await user.setProfileImage({ file: blob });
          } else {
            const extMatch = avatarUri.split('.').pop()?.toLowerCase();
            const ext = extMatch === 'png' || extMatch === 'webp' ? extMatch : 'jpg';
            const mimeType =
              ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
            await user.setProfileImage({
              file: {
                uri: avatarUri,
                type: mimeType,
                name: `avatar.${ext}`,
              } as unknown as File,
            });
          }
        }

        await user.updateMetadata({
          unsafeMetadata: {
            fullName: cleanName,
            phone: cleanPhone,
            homeAddress: cleanAddress,
            onboardingCompleted: true,
            ...(role ? { role } : {}),
          },
        });

        const nameParts = cleanName.split(/\s+/).filter(Boolean);
        const firstName = nameParts[0] ?? cleanName;
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined;

        try {
          await user.update({
            firstName,
            ...(lastName ? { lastName } : {}),
          });
        } catch {
          // Clerk instance may disable first_name/last_name attributes; unsafeMetadata persists fullName.
        }

        await user.reload();
      } catch (err) {
        throw normalizeAuthError(err, t('authSaveProfileError'));
      }
    },
    [normalizeAuthError, t, user]
  );

  const signOut = useCallback(async () => {
    try {
      await clerkSignOut();
    } catch (err) {
      throw normalizeAuthError(err, t('authSignOutError'));
    }
  }, [clerkSignOut, normalizeAuthError, t]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: isSignedIn && user ? user : null,
      profile,
      isLoaded,
      isSignedIn,
      isLoading,
      isProfileLoading,
      getToken,
      refreshProfile,
      setRole,
      saveOnboardingProfile,
      signOut,
    }),
    [
      getToken,
      isLoaded,
      isLoading,
      isProfileLoading,
      isSignedIn,
      profile,
      refreshProfile,
      saveOnboardingProfile,
      setRole,
      signOut,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
