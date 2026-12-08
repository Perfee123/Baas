import { useLocalSearchParams } from 'expo-router';
import { WorkerRequestsScreen } from '@/components/marketplace/WorkerRequestsScreen';

export default function WorkerJobs() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialJobsTab =
    tab === 'incoming'
      ? 'incoming'
      : tab === 'active' || tab === 'completed' || tab === 'rejected'
        ? 'active'
        : 'gigs';
  const initialAcceptedFilter = tab === 'completed' ? 'completed' : 'active';
  const initialDeclined = tab === 'rejected';

  return (
    <WorkerRequestsScreen
      key={`${initialJobsTab}:${initialAcceptedFilter}:${initialDeclined ? '1' : '0'}`}
      title="tabJobs"
      list="incoming"
      jobsTabs
      initialJobsTab={initialJobsTab}
      initialAcceptedFilter={initialAcceptedFilter}
      initialShowDeclined={initialDeclined}
    />
  );
}
