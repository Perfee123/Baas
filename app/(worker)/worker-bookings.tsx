import { WorkerRequestsScreen } from '@/components/marketplace/WorkerRequestsScreen';
import { useLocalSearchParams } from 'expo-router';

export default function WorkerBookings() {
  const { tab } = useLocalSearchParams<{tab?: string}>();
  return <WorkerRequestsScreen key={tab} title="tabBookings" list="active" bookingTabs
    initialBookingTab={tab === 'completed' ? 'completed' : 'active'} />;
}
