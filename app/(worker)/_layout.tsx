import { Tabs } from 'expo-router';
import { useCallback } from 'react';
import { Briefcase, CalendarDays, Home, MessageCircle } from 'lucide-react-native';
import { Colors, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { WorkerApplicationContext } from '@/components/marketplace/WorkerRequestsScreen';

export default function WorkerLayout() {
  const { sessionId } = useAuth();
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
  return (
    <WorkerApplicationContext.Provider value={status}>
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: Colors.primaryBright,
      tabBarInactiveTintColor: Colors.textSecondary,
      tabBarStyle: { backgroundColor: Colors.background, borderTopColor: Colors.border },
      tabBarLabelStyle: { fontFamily: Typography.fonts.bodySemiBold },
      sceneStyle: { backgroundColor: Colors.background },
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabHome'), tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
      <Tabs.Protected guard={status.loading || status.data?.verification === 'approved'}>
        <Tabs.Screen name="jobs" options={{ title: t('tabJobs'), tabBarIcon: ({ color, size }) => <Briefcase color={color} size={size} /> }} />
        <Tabs.Screen name="worker-bookings" options={{ title: t('tabBookings'), tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} /> }} />
        <Tabs.Screen name="worker-chats" options={{ title: t('tabInbox'), tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} /> }} />
      </Tabs.Protected>
    </Tabs>
    </WorkerApplicationContext.Provider>
  );
}
