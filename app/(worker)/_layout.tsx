import { Tabs } from 'expo-router';
import { useCallback } from 'react';
import { ClipboardList, Home, Mail, User, Wallet } from 'lucide-react-native';
import { FloatingTabBar } from '@/components/ui/FloatingTabBar';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { WorkerApplicationContext } from '@/components/marketplace/WorkerRequestsScreen';

const WORKER_TAB_ICONS = { index: Home, jobs: ClipboardList, 'worker-chats': Mail, 'worker-earnings': Wallet, 'worker-profile': User };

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
      <Tabs tabBar={(props) => <FloatingTabBar {...props} icons={WORKER_TAB_ICONS} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: Colors.background } }}>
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
