import { useFocusEffect } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { backendErrorCode, isMissingBackendFeature } from '@/lib/backendErrors';
import { actOnBooking, type BookingPayload } from '@/lib/directBookings';
import type { DirectBookingAction } from '@/types/database';

export function useFocusedBookingQuery<T>(read: () => Promise<T>, interval = 15000) {
  const [result, setResult] = useState<{ read: typeof read; data?: T; error?: unknown }>();
  const [refreshing, setRefreshing] = useState(false);
  const revision = useRef(0);
  const visible = useRef(false);
  const inFlight = useRef(false);
  const missingBackend = useRef(false);
  const refresh = useCallback(async (manual = false) => {
    const request = ++revision.current;
    inFlight.current = true;
    if (manual) setRefreshing(true);
    try {
      const data = await read();
      if (request === revision.current && visible.current) {
        missingBackend.current = false;
        setResult((prev) => {
          if (
            prev &&
            prev.read === read &&
            !prev.error &&
            JSON.stringify(prev.data) === JSON.stringify(data)
          ) {
            return prev;
          }
          return { read, data };
        });
      }
    } catch (error) {
      if (request === revision.current && visible.current) {
        missingBackend.current = isMissingBackendFeature(error);
        setResult({ read, error: error ?? new Error('Query failed') });
      }
    } finally {
      if (request === revision.current && visible.current) {
        inFlight.current = false;
        setRefreshing(false);
      }
    }
  }, [read]);

  useFocusEffect(useCallback(() => {
    visible.current = true;
    const refreshAutomatically = () => {
      if (!inFlight.current && !missingBackend.current) void refresh();
    };
    void refresh();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshAutomatically();
    });
    const timer = interval > 0 ? setInterval(() => {
      if (AppState.currentState === 'active') refreshAutomatically();
    }, interval) : undefined;
    return () => {
      visible.current = false;
      inFlight.current = false;
      revision.current += 1;
      foreground.remove();
      clearInterval(timer);
    };
  }, [interval, refresh]));

  const current = result?.read === read ? result : undefined;
  return { data: current?.data, failed: Boolean(current?.error), unavailable: isMissingBackendFeature(current?.error),
    loading: !current, refreshing, refresh };
}

export function useDirectBookingAction(id: string, refresh: () => Promise<void>) {
  const { client } = useAuth();
  const [pending, setPending] = useState<DirectBookingAction | null>(null);
  const [feedback, setFeedback] = useState<{ message: TranslationKey; error: boolean }>();
  const locked = useRef(false);
  const retry = useRef<{ signature: string; key: string } | null>(null);

  async function run(action: DirectBookingAction, payload: BookingPayload = {}) {
    if (locked.current) return false;
    locked.current = true;
    setPending(action);
    setFeedback(undefined);
    try {
      const signature = JSON.stringify([action, payload]);
      if (retry.current?.signature !== signature) retry.current = { signature, key: randomUUID() };
      await actOnBooking(client, id, retry.current.key, action, payload);
      retry.current = null;
      await refresh();
      if (action !== 'send_message') setFeedback({ message: 'directActionSaved', error: false });
      return true;
    } catch (error) {
      const code = backendErrorCode(error);
      if (code === '55000' || code === '42501') await refresh();
      setFeedback({ message: isMissingBackendFeature(error) ? 'directBackendUnavailable'
        : code === '55000' ? 'directActionChanged' : 'directActionFailed', error: true });
      return false;
    } finally {
      locked.current = false;
      setPending(null);
    }
  }

  return { run, feedback, pending };
}
