import React from 'react';
import { Stack, useSegments } from 'expo-router';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

export default function AuthLayout() {
  const { isSignedIn, isProfileLoading, profile } = useAuth();
  const segments = useSegments();

  const segs = segments as string[];
  const inAuthGroup = segs[0] === '(auth)';
  const currentAuthScreen = segs[1];

  // Wait for profile hydration during active sign-in before altering route guards
  const authSettled = !isSignedIn || (!isProfileLoading && Boolean(profile));

  // Keep unauthenticated screens mounted while actively fading out to (tabs) / onboarding
  const transitioningFromUnauth =
    inAuthGroup &&
    (currentAuthScreen === 'login' ||
      currentAuthScreen === 'signup' ||
      currentAuthScreen === 'verify-otp' ||
      currentAuthScreen === 'forgot-password');

  const allowUnauth = !isSignedIn || !authSettled || transitioningFromUnauth;
  const allowChooseRole = Boolean(
    isSignedIn && authSettled && (!profile?.onboardingCompleted || profile.role === 'customer')
  );
  const allowAboutYou = Boolean(
    isSignedIn && authSettled && profile?.roleSelected
  );

  const initialRouteName =
    !isSignedIn || !authSettled
      ? 'login'
      : !profile?.roleSelected
        ? 'choose-role'
        : 'about-you';

  return (
    <Stack
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        animation: 'ios_from_right',
        animationDuration: 180,
      }}>
      <Stack.Protected guard={allowUnauth}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="verify-otp" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      <Stack.Protected guard={allowChooseRole}>
        <Stack.Screen name="choose-role" />
      </Stack.Protected>
      <Stack.Protected guard={allowAboutYou}>
        <Stack.Screen name="about-you" />
      </Stack.Protected>
    </Stack>
  );
}
