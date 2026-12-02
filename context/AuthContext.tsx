import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { Platform } from 'react-native';
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/expo';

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

  const isSignedIn = Boolean(rawSignedIn);
  const isLoaded = isAuthLoaded && (!isSignedIn || isUserLoaded);
  const isLoading = !isLoaded;

  const profile = useMemo(() => {
    if (!isSignedIn || !user) return null;
    return buildProfileFromUser(user);
  }, [isSignedIn, user]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await user.reload();
  }, [user]);

  const setRole = useCallback(
    async (role: BaasRole) => {
      if (!user) {
        throw new Error('No active user session found.');
      }
      await user.updateMetadata({
        unsafeMetadata: {
          role,
        },
      });
      await user.reload();
    },
    [user]
  );

  const saveOnboardingProfile = useCallback(
    async ({ fullName, phone, homeAddress, avatarUri, role }: SaveOnboardingProfileInput) => {
      if (!user) {
        throw new Error('Your session expired. Please sign in again.');
      }

      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();
      const cleanAddress = homeAddress.trim();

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
    },
    [user]
  );

  const signOut = useCallback(async () => {
    await clerkSignOut();
  }, [clerkSignOut]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: isSignedIn && user ? user : null,
      profile,
      isLoaded,
      isSignedIn,
      isLoading,
      isProfileLoading: isSignedIn && !isUserLoaded,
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
      isSignedIn,
      isUserLoaded,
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
