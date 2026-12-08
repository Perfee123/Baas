import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import 'react-native-reanimated';

import { ModalPortalProvider } from '@/components/ui/BottomSheetModal';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import {
  NetworkProvider,
  OfflineBanner,
  OfflineFallbackScreen,
  RootErrorBoundary,
  useNetworkStatus,
} from '@/components/ui/NetworkStatus';
import { Colors, Spacing } from '@/constants/theme';
import { AppStateProvider } from '@/context/AppStateContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { LanguageProvider, useLanguage } from '@/context/LanguageContext';

void SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error('Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in environment configuration.');
}

const BaasLightTheme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.primaryBright,
    background: Colors.background,
    card: Colors.background,
    text: Colors.textPrimary,
    border: Colors.border,
    notification: Colors.primaryBright,
  },
};

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { isLoading, isProfileLoading, isSignedIn, profile, profileLoadFailed, profileFailure, canRetryProfile, retryProfile, signOut } = useAuth();
  const { isOffline, isChecking, checkNow } = useNetworkStatus();
  const { t } = useLanguage();
  const segments = useSegments();
  const router = useRouter();
  const rootNavState = useRootNavigationState();
  const lastRedirectRef = useRef<string | null>(null);
  const splashHiddenRef = useRef(false);

  const isNavigationReady = Boolean(rootNavState?.key);
  const segsKey = (segments as string[]).join('/');

  const isAuthSettled = !isLoading && (!isSignedIn || (!isProfileLoading && Boolean(profile)));
  const isCustomer = profile?.role === 'customer';
  const isWorker = profile?.role === 'worker';
  const isWorkerReady = Boolean(isSignedIn && isWorker && profile.roleSelected && profile.onboardingCompleted);
  const isFullyOnboarded = Boolean(isSignedIn && isCustomer && profile.roleSelected && profile.onboardingCompleted);

  // Keep native splash visible until fonts and initial auth state settle;
  // reveal OfflineFallbackScreen immediately if offline on boot, or ConstructionLoader after 900ms.
  useEffect(() => {
    if (!fontsReady || splashHiddenRef.current) return;

    if (!isLoading || isOffline) {
      const frame = requestAnimationFrame(() => {
        if (!splashHiddenRef.current) {
          splashHiddenRef.current = true;
          void SplashScreen.hideAsync();
        }
      });
      return () => cancelAnimationFrame(frame);
    }

    if (isLoading) {
      const fallbackTimer = setTimeout(() => {
        if (!splashHiddenRef.current) {
          splashHiddenRef.current = true;
          void SplashScreen.hideAsync();
        }
      }, 900);
      return () => clearTimeout(fallbackTimer);
    }
  }, [fontsReady, isLoading, isOffline]);

  useEffect(() => {
    if (!isNavigationReady || !isAuthSettled || (isSignedIn && !isCustomer && !isWorker)) return;

    const segs = segsKey ? segsKey.split('/') : [];
    const inAuthGroup = segs[0] === '(auth)';
    const authScreen = segs[1];
    const isPublicLegalRoute = segs[0] === 'legal';
    const isWorkerOnlyRoute =
      segs[0] === '(worker)' || segs[0] === 'manage-portfolio' || segs[0] === 'create-quotation';
    const isCustomerOnlyRoute =
      segs[0] === '(tabs)' ||
      segs[0] === 'search' ||
      segs[0] === 'worker' ||
      segs[0] === 'promo' ||
      segs[0] === 'post-gig' ||
      segs[0] === 'book-service' ||
      segs[0] === 'checkout' ||
      segs[0] === 'account-security' ||
      segs[0] === 'add-card';

    let target: string | null = null;

    if (!isSignedIn) {
      if (isPublicLegalRoute) {
        target = null;
      } else if (!inAuthGroup || authScreen === 'choose-role' || authScreen === 'about-you') {
        target = '/(auth)/login';
      }
    } else if (!profile?.roleSelected) {
      if (!isPublicLegalRoute && (!inAuthGroup || authScreen !== 'choose-role')) {
        target = '/(auth)/choose-role';
      }
    } else if (!profile.onboardingCompleted) {
      if (
        !isPublicLegalRoute &&
        (!inAuthGroup || (authScreen !== 'about-you' && authScreen !== 'choose-role'))
      ) {
        target = '/(auth)/about-you';
      }
    } else if (inAuthGroup && (isWorkerReady || (authScreen !== 'about-you' && authScreen !== 'choose-role'))) {
      target = isWorkerReady ? '/(worker)' : '/(tabs)';
    } else if (isFullyOnboarded && isWorkerOnlyRoute) {
      target = '/(tabs)';
    } else if (isWorkerReady && isCustomerOnlyRoute) {
      target = '/(worker)';
    }

    if (target) {
      const redirectKey = `${segsKey}->${target}`;
      if (lastRedirectRef.current !== redirectKey) {
        lastRedirectRef.current = redirectKey;
        router.replace(target as never);
      }
    } else {
      lastRedirectRef.current = null;
    }
  }, [isAuthSettled, isCustomer, isFullyOnboarded, isNavigationReady, isSignedIn, isWorker, isWorkerReady, profile, router, segsKey]);

  if (isLoading || isProfileLoading) {
    if (isOffline) {
      return (
        <OfflineFallbackScreen
          onRetry={() => void checkNow()}
          retrying={isChecking}
        />
      );
    }
    return (
      <View style={styles.loadingContainer}>
        <ConstructionLoader message={t('preparingBaas')} size="lg" />
      </View>
    );
  }

  if (profileLoadFailed || (isSignedIn && !isCustomer && !isWorker)) {
    return (
      <View style={styles.profileError}>
        <StatusBanner
          message={t(profileLoadFailed ? profileFailure ?? 'authRefreshProfileError' : 'roleUnderMaintenance')}
          tone="error"
        />
        {canRetryProfile ? <Button label={t('retry')} onPress={retryProfile} /> : null}
        <Button label={t('logOut')} onPress={() => void signOut().catch(() => {})} />
      </View>
    );
  }

  return (
    <Stack
      initialRouteName={isWorkerReady ? '(worker)' : isFullyOnboarded ? '(tabs)' : '(auth)'}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        animation: 'slide_from_right',
        animationDuration: 150,
        gestureEnabled: true,
      }}>
      <Stack.Protected guard={isFullyOnboarded}>
        <Stack.Screen
          name="(tabs)"
          options={{ headerShown: false, animation: 'fade', animationDuration: 110 }}
        />
        <Stack.Screen
          name="search"
          options={{ headerShown: false, animation: 'fade_from_bottom', animationDuration: 140 }}
        />
        <Stack.Screen
          name="worker/[id]"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="promo/[id]"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="post-gig"
          options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 170 }}
        />
        <Stack.Screen
          name="book-service"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="checkout"
          options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 170 }}
        />
        <Stack.Screen
          name="account-security"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="add-card"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
      </Stack.Protected>
      <Stack.Protected guard={isWorkerReady}>
        <Stack.Screen name="(worker)" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="manage-portfolio"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="create-quotation"
          options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 170 }}
        />
      </Stack.Protected>
      <Stack.Protected guard={isFullyOnboarded || isWorkerReady}>
        <Stack.Screen
          name="worker-portfolio"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen
          name="worker-reviews"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }}
        />
        <Stack.Screen name="change-password"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 150 }} />
        <Stack.Screen name="booking-detail" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="job-completion"
          options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 170 }} />
        <Stack.Screen name="job-timer"
          options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 170 }} />
      </Stack.Protected>
      <Stack.Screen
        name="(auth)"
        options={{ headerShown: false, animation: 'fade', animationDuration: 110 }}
      />
      <Stack.Screen
        name="legal"
        options={{ headerShown: false, animation: 'slide_from_bottom', animationDuration: 160 }}
      />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);

  if (!fontsReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <NetworkProvider>
          <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
            <ThemeProvider value={BaasLightTheme}>
              <LanguageProvider>
                <RootErrorBoundary>
                  <AuthProvider>
                    <AppStateProvider>
                      <ModalPortalProvider>
                        <RootNavigator fontsReady={fontsReady} />
                        <OfflineBanner />
                        <StatusBar style="dark" />
                      </ModalPortalProvider>
                    </AppStateProvider>
                  </AuthProvider>
                </RootErrorBoundary>
              </LanguageProvider>
            </ThemeProvider>
          </ClerkProvider>
        </NetworkProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  profileError: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: Colors.background,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  flex: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
