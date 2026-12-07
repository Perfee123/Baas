import { useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useFocusedBookingQuery } from './useDirectBookings';

export function useWorkerHiringAvailability(workerId?: string) {
  const read = useCallback(async () => {
    if (!workerId) return false;
    const { data, error } = await supabase.from('worker_directory').select('is_available')
      .eq('id', workerId).maybeSingle();
    if (error) throw error;
    return data?.is_available === true;
  }, [workerId]);
  return useFocusedBookingQuery(read);
}
