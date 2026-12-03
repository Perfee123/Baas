import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';

const PROBE_TIMEOUT_MS = 4500;
const OFFLINE_RECHECK_MS = 12000;
const ONLINE_RECHECK_MS = 30000;

export function isLikelyNetworkError(err: unknown): boolean {
  if (!err) return false;
  const raw =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
          ? (err as { message: string }).message
          : '';
  const lower = raw.toLowerCase();
  return (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('network error') ||
    lower.includes('internet connection') ||
    lower.includes('err_network') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('timed out') ||
    lower.includes('offline')
  );
}

async function probeInternetReachability(): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();
  const probeUrl = supabaseUrl
    ? `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/`
    : 'https://clients3.google.com/generate_204';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(probeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
      headers: supabaseUrl && supabaseKey ? { apikey: supabaseKey } : undefined,
    });
    // Any HTTP response confirms network reachability
    return response.status >= 100;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

interface NetworkContextValue {
  isOffline: boolean;
  isChecking: boolean;
  checkNow: () => Promise<boolean>;
  markOfflineSuspected: () => void;
}

const NetworkContext = createContext<NetworkContextValue>({
  isOffline: false,
  isChecking: false,
  checkNow: async () => true,
  markOfflineSuspected: () => {},
});

export function useNetworkStatus(): NetworkContextValue {
  return useContext(NetworkContext);
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const checkNow = useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    setIsChecking(true);
    const task = (async () => {
      try {
        const reachable = await probeInternetReachability();
        setIsOffline(!reachable);
        return reachable;
      } finally {
        setIsChecking(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, []);

  const markOfflineSuspected = useCallback(() => {
    void checkNow();
  }, [checkNow]);

  useEffect(() => {
    void checkNow();

    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev !== 'active' && nextState === 'active') {
        void checkNow();
      }
    });

    let cleanupWeb: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOnline = () => void checkNow();
      const handleOffline = () => setIsOffline(true);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      cleanupWeb = () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      sub.remove();
      cleanupWeb?.();
    };
  }, [checkNow]);

  useEffect(() => {
    const intervalMs = isOffline ? OFFLINE_RECHECK_MS : ONLINE_RECHECK_MS;
    const timer = setInterval(() => {
      if (appStateRef.current === 'active') {
        void checkNow();
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [checkNow, isOffline]);

  const value = useMemo<NetworkContextValue>(
    () => ({
      isOffline,
      isChecking,
      checkNow,
      markOfflineSuspected,
    }),
    [checkNow, isChecking, isOffline, markOfflineSuspected]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

/**
 * Floating top offline banner shown whenever the device loses internet connectivity.
 */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { isOffline, isChecking, checkNow } = useNetworkStatus();

  if (!isOffline) {
    return null;
  }

  return (
    <Animated.View
      entering={FadeInUp.duration(200)}
      exiting={FadeOutUp.duration(180)}
      pointerEvents="box-none"
      style={[styles.bannerHost, { top: Math.max(insets.top, 10) + 6 }]}>
      <View style={styles.bannerCard} accessibilityRole="alert">
        <View style={styles.bannerIconWrap}>
          <WifiOff size={17} color={Colors.danger} strokeWidth={2.2} />
        </View>
        <View style={styles.bannerCopy}>
          <Text style={styles.bannerTitle}>{t('noInternetTitle')}</Text>
          <Text style={styles.bannerSub}>{t('noInternetShort')}</Text>
        </View>
        <Pressable
          onPress={() => void checkNow()}
          disabled={isChecking}
          hitSlop={8}
          style={({ pressed }) => [styles.retryPill, pressed && styles.retryPillPressed]}>
          {isChecking ? (
            <ActivityIndicator size="small" color={Colors.danger} />
          ) : (
            <Text style={styles.retryPillText} numberOfLines={1}>
              {t('retry')}
            </Text>
          )}
        </Pressable>
      </View>
    </Animated.View>
  );
}

/**
 * Full-screen offline state used when cold-start initialization cannot proceed without internet.
 */
export function OfflineFallbackScreen({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) {
  const { t } = useLanguage();

  return (
    <View style={styles.fallbackRoot}>
      <View style={styles.fallbackCard}>
        <View style={styles.fallbackIcon}>
          <WifiOff size={28} color={Colors.danger} strokeWidth={2} />
        </View>
        <Text style={styles.fallbackTitle}>{t('noInternetTitle')}</Text>
        <Text style={styles.fallbackBody}>{t('noInternetFallbackBody')}</Text>
        <Button label={t('tryAgain')} onPress={onRetry} loading={retrying} />
      </View>
    </View>
  );
}

function LocalizedErrorFallback({
  networkIssue,
  onReset,
}: {
  networkIssue: boolean;
  onReset: () => void;
}) {
  const { t } = useLanguage();

  return (
    <View style={styles.fallbackRoot}>
      <View style={styles.fallbackCard}>
        <View style={[styles.fallbackIcon, !networkIssue && styles.fallbackIconWarn]}>
          {networkIssue ? (
            <WifiOff size={28} color={Colors.danger} strokeWidth={2} />
          ) : (
            <AlertTriangle size={28} color={Colors.amber} strokeWidth={2} />
          )}
        </View>
        <Text style={styles.fallbackTitle}>
          {networkIssue ? t('noInternetTitle') : t('somethingWentWrongTitle')}
        </Text>
        <Text style={styles.fallbackBody}>
          {networkIssue ? t('networkIssueBody') : t('unexpectedErrorBody')}
        </Text>
        <Pressable
          onPress={onReset}
          style={({ pressed }) => [
            styles.boundaryBtn,
            pressed && styles.boundaryBtnPressed,
          ]}>
          <RefreshCw size={16} color={Colors.textInverse} strokeWidth={2.2} />
          <Text style={styles.boundaryBtnText}>{t('reloadApp')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

interface RootErrorBoundaryState {
  error: Error | null;
}

export class RootErrorBoundary extends Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  state: RootErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return { error };
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    return (
      <LocalizedErrorFallback
        networkIssue={isLikelyNetworkError(error)}
        onReset={this.handleReset}
      />
    );
  }
}

const styles = StyleSheet.create({
  bannerHost: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 9998,
    elevation: 9998,
    alignItems: 'center',
  },
  bannerCard: {
    width: '100%',
    maxWidth: 500,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.card,
    backgroundColor: Colors.errorBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    shadowColor: '#0B1324',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  bannerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bannerCopy: {
    flex: 1,
    minWidth: 0,
  },
  bannerTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.danger,
    flexShrink: 1,
  },
  bannerSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.micro,
    color: Colors.textSecondary,
    marginTop: 1,
    flexShrink: 1,
  },
  retryPill: {
    minWidth: 64,
    minHeight: 32,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  retryPillPressed: {
    backgroundColor: Colors.surface,
  },
  retryPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.micro,
    color: Colors.danger,
  },
  fallbackRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xxl,
  },
  fallbackCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.surface,
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xxl,
    alignItems: 'center',
  },
  fallbackIcon: {
    width: 60,
    height: 60,
    borderRadius: Radii.pill,
    backgroundColor: Colors.errorBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  fallbackIconWarn: {
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
  },
  fallbackTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h2,
    color: Colors.textPrimary,
    textAlign: 'center',
    flexShrink: 1,
  },
  fallbackBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
    flexShrink: 1,
  },
  boundaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radii.input,
    backgroundColor: Colors.primaryBright,
  },
  boundaryBtnPressed: {
    backgroundColor: Colors.primary,
  },
  boundaryBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
    flexShrink: 1,
    textAlign: 'center',
  },
});
