import { Redirect, Tabs } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useCallback } from 'react';
import { Easing } from 'react-native';
import { ClipboardList, Home, Mail, User, Wallet } from 'lucide-react-native';
import { useUnreadBookingNotificationCounts } from '@/components/home/NotificationsSheet';
import { FloatingTabBar } from '@/components/ui/FloatingTabBar';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { WorkerApplicationContext } from '@/components/marketplace/WorkerRequestsScreen';
import { listDirectBookings } from '@/lib/directBookings';

const WORKER_TAB_ICONS = { index: Home, jobs: ClipboardList, 'worker-chats': Mail, 'worker-earnings': Wallet, 'worker-profile': User };

export default function WorkerLayout() {
  const { isLoading, isProfileLoading, isSignedIn, profile, sessionId } = useAuth();

  if (!isLoading && !isProfileLoading) {
    if (!isSignedIn) {
      return <Redirect href="/(auth)/login" />;
    }
    if (profile?.role !== 'worker') {
      return <Redirect href="/(tabs)" />;
    }
    if (!profile.roleSelected) {
      return <Redirect href="/(auth)/choose-role" />;
    }
    if (!profile.onboardingCompleted) {
      return <Redirect href="/(auth)/about-you" />;
    }
  }

  return <ScopedWorkerLayout key={sessionId} />;
}

function ScopedWorkerLayout() {
  const { t } = useLanguage();
  const { client } = useAuth();
  const read = useCallback(async () => {
    const { data, error } = await client.rpc('get_my_worker_profile').retry(false);
    if (error) throw error;
    return data as WorkerApplication | null;
  }, [client]);
  const status = useFocusedBookingQuery(read);
  const workerId = status.data?.id;
  const approved = status.data?.verification === 'approved';

  const readIncoming = useCallback(async () => {
    if (!approved || !workerId) return 0;
    const { bookings } = await listDirectBookings(client, 'incoming', 20, 'requests', {
      workerId,
    });
    return bookings.length;
  }, [approved, client, workerId]);

  const incomingQuery = useFocusedBookingQuery(readIncoming, 15000);
  const { bookingCount: unreadBookingNotifications, messageCount: unreadMessageNotifications } =
    useUnreadBookingNotificationCounts(approved);

  const jobsBadge = Math.max(unreadBookingNotifications, incomingQuery.data ?? 0);

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) => (
      <FloatingTabBar
        {...props}
        icons={WORKER_TAB_ICONS}
        badges={{
          jobs: jobsBadge,
          'worker-chats': unreadMessageNotifications,
        }}
      />
    ),
    [jobsBadge, unreadMessageNotifications]
  );
  return (
    <WorkerApplicationContext.Provider value={status}>
      <Tabs
        tabBar={renderTabBar}
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,
          lazy: false,
          freezeOnBlur: false,
          animation: 'fade',
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: 180,
              easing: Easing.out(Easing.cubic),
            },
          },
          sceneStyle: { backgroundColor: Colors.background },
        }}>
        <Tabs.Screen name="index" options={{ title: t('tabHome') }} />
        <Tabs.Protected guard={status.loading || status.data?.verification === 'approved'}>
          <Tabs.Screen name="jobs" options={{ title: t('tabJobs') }} />
          <Tabs.Screen name="worker-bookings" options={{ title: t('tabBookings'), href: null }} />
          <Tabs.Screen name="worker-chats" options={{ title: t('tabInbox') }} />
          <Tabs.Screen name="worker-earnings" options={{ title: t('earningsTitle') }} />
        </Tabs.Protected>
        <Tabs.Screen name="worker-profile" options={{ title: t('tabProfile') }} />
      </Tabs>
    </WorkerApplicationContext.Provider>
  );
}
