import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import {
  AlertCircle,
  ArrowLeftRight,
  BadgeCheck,
  Check,
  Clock,
  Edit3,
  LogOut,
  ShieldCheck,
  Wrench,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel, type TranslationKey } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { BookingList } from '@/lib/directBookings';
import { getWorkerExtendedDetails, type WorkerExtendedDetails } from '@/lib/workerPrefs';
import { hapticLight, hapticMedium } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';
import { DirectBookingList } from './DirectBookingList';
import { WorkerRegistrationForm, type WorkerApplication } from '@/components/auth/WorkerRegistrationForm';

export const WorkerApplicationContext = createContext<{
  data?: WorkerApplication | null;
  loading: boolean;
  failed: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
} | null>(null);

function AnimatedStatusAura({ tone }: { tone: 'pending' | 'rejected' }) {
  const pulse = useSharedValue(0.96);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.96, { duration: 1600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [pulse]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const isPending = tone === 'pending';

  return (
    <View style={styles.glowAuraWrap}>
      <Animated.View style={[styles.glowSvgWrap, glowStyle]} pointerEvents="none">
        <Svg width={120} height={120} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id="workerStatusGlow" cx="50%" cy="50%" r="50%">
              <Stop
                offset="0%"
                stopColor={isPending ? '#F59E0B' : '#DC2626'}
                stopOpacity="0.34"
              />
              <Stop
                offset="65%"
                stopColor={isPending ? '#FBBF24' : '#F87171'}
                stopOpacity="0.12"
              />
              <Stop
                offset="100%"
                stopColor={isPending ? '#F59E0B' : '#DC2626'}
                stopOpacity="0"
              />
            </RadialGradient>
          </Defs>
          <Circle cx="60" cy="60" r="56" fill="url(#workerStatusGlow)" />
        </Svg>
      </Animated.View>

      <View
        style={[
          styles.auraIconCircle,
          isPending ? styles.auraIconPending : styles.auraIconRejected,
        ]}>
        {isPending ? (
          <Clock size={36} color={Colors.amber} strokeWidth={2.2} />
        ) : (
          <AlertCircle size={36} color={Colors.danger} strokeWidth={2.2} />
        )}
      </View>
    </View>
  );
}

export function WorkerRequestsScreen({
  title,
  list,
  chat,
  home,
}: {
  title: TranslationKey;
  list: BookingList;
  chat?: boolean;
  home?: boolean;
}) {
  const { t, language } = useLanguage();
  const { profile, signOut, setRole } = useAuth();
  const { categories } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<WorkerApplication | null>();
  const [saved, setSaved] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);
  const [localExtended, setLocalExtended] = useState<WorkerExtendedDetails | null>(null);
  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;

  useEffect(() => {
    if (!home || !profile?.id) return;
    let active = true;
    void getWorkerExtendedDetails(profile.id).then((res) => {
      if (active) setLocalExtended(res);
    });
    return () => {
      active = false;
    };
  }, [home, profile?.id, editing, worker]);

  const workerCategories = useMemo(() => {
    if (!worker) return [];
    const matched = worker.category_ids
      .map((id) => categories.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    if (
      localExtended?.extraRoleSlugs?.includes('cleaner') &&
      !matched.some((c) => c.slug === 'cleaner')
    ) {
      matched.push({
        id: 'cat-cleaner-extra',
        slug: 'cleaner',
        name: 'Cleaner',
        description: null,
        icon_name: 'sparkles',
        base_hourly_rate_lkr: 1500,
        supports_half_hour: true,
        sort_order: 8,
        is_active: true,
        created_at: '',
      });
    }
    return matched;
  }, [categories, localExtended?.extraRoleSlugs, worker]);

  async function logOut() {
    hapticMedium();
    setFailed(false);
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  async function returnToCustomer() {
    hapticLight();
    setSwitching(true);
    setSwitchFailed(false);
    try {
      await setRole('customer');
      router.replace('/(tabs)');
    } catch {
      setSwitchFailed(true);
    } finally {
      setSwitching(false);
    }
  }

  if (editing !== undefined) {
    return (
      <WorkerRegistrationForm
        application={editing ?? undefined}
        onBack={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          setSaved(true);
          void application?.refresh();
        }}
      />
    );
  }

  const displayPlaces =
    worker?.work_places && worker.work_places.length > 0
      ? worker.work_places
      : localExtended?.workPlaces && localExtended.workPlaces.length > 0
        ? localExtended.workPlaces
        : worker?.location_area
          ? [worker.location_area]
          : [];

  const tradesDisplay =
    workerCategories.length > 0
      ? workerCategories.map((c) => getCategoryLabel(c.slug, c.name, language)).join(', ')
      : t('workerAccount');

  if (home && application?.loading) {
    return (
      <View style={[styles.centerRoot, { paddingTop: insets.top }]}>
        <ConstructionLoader message={t('loadingText')} size="lg" />
      </View>
    );
  }

  // Whole-page centered layout matching Checkout "Payment Confirmed" screen for Pending / Declined states
  if (home && worker && (worker.verification === 'pending' || worker.verification === 'rejected')) {
    const isPending = worker.verification === 'pending';

    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.centeredPageContent,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 116 },
        ]}
        showsVerticalScrollIndicator={false}>
        <AnimatedStatusAura tone={isPending ? 'pending' : 'rejected'} />

        <Text style={styles.statusPageTitle}>
          {t(isPending ? 'workerReviewPendingTitle' : 'workerReviewDeclinedTitle')}
        </Text>
        <Text style={styles.statusPageSub}>
          {t(isPending ? 'workerPendingTimeline' : 'workerRejected')}
        </Text>

        {saved ? (
          <View style={styles.fullWidthBanner}>
            <StatusBanner message={t('directActionSaved')} tone="success" />
          </View>
        ) : null}
        {failed ? (
          <View style={styles.fullWidthBanner}>
            <StatusBanner message={t('directActionFailed')} tone="error" />
          </View>
        ) : null}
        {switchFailed ? (
          <View style={styles.fullWidthBanner}>
            <StatusBanner message={t('authSaveRoleError')} tone="error" />
          </View>
        ) : null}

        {/* Verification Process & Profile Summary Card (mirroring Checkout receiptCard) */}
        <View style={styles.fullWidth}>
          <Card surface="secondary" radius="lg" padding="lg" style={styles.processCard}>
            <Text style={styles.processEyebrow}>{t('verificationProcessTitle')}</Text>

            <View style={styles.processSteps}>
              <View style={styles.trackerRow}>
                <View style={[styles.trackerDot, styles.trackerDotDone]}>
                  <Check size={12} color={Colors.textInverse} strokeWidth={3} />
                </View>
                <Text style={styles.trackerTextDone}>{t('workerReviewStep1')}</Text>
              </View>

              <View style={styles.trackerLine} />

              <View style={styles.trackerRow}>
                <View
                  style={[
                    styles.trackerDot,
                    isPending ? styles.trackerDotActive : styles.trackerDotError,
                  ]}>
                  {isPending ? (
                    <Clock size={12} color={Colors.amber} strokeWidth={2.5} />
                  ) : (
                    <AlertCircle size={12} color={Colors.danger} strokeWidth={2.5} />
                  )}
                </View>
                <Text style={styles.trackerTextActive}>
                  {t(isPending ? 'workerReviewStep2' : 'workerReviewDeclinedTitle')}
                </Text>
              </View>

              <View style={styles.trackerLine} />

              <View style={styles.trackerRow}>
                <View style={styles.trackerDot} />
                <Text style={styles.trackerTextMuted}>{t('workerReviewStep3')}</Text>
              </View>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{t('fullNameLabel')}</Text>
              <Text numberOfLines={1} style={styles.summaryValWrap}>
                {worker.full_name}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{t('workerTradesLabel')}</Text>
              <Text numberOfLines={2} style={styles.summaryValWrap}>
                {tradesDisplay}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{t('workerRateLabel')}</Text>
              <Text style={[styles.summaryValWrap, { color: Colors.primary }]}>
                {formatLkr(Number(worker.hourly_rate_lkr))}
                {t('perHr')}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{t('workerAreaLabel')}</Text>
              <Text numberOfLines={2} style={styles.summaryValWrap}>
                {displayPlaces.join(', ') || worker.location_area}
              </Text>
            </View>
          </Card>
        </View>

        <View style={styles.centeredActions}>
          <Button
            label={t('editProfileBtn')}
            onPress={() => {
              setSaved(false);
              setEditing(worker);
            }}
            leftIcon={<Edit3 size={17} color={Colors.textInverse} strokeWidth={2.2} />}
          />
          {profile?.canReturnToCustomer ? (
            <Button
              label={t('returnToCustomerAccount')}
              variant="outline"
              loading={switching}
              disabled={signingOut}
              onPress={() => void returnToCustomer()}
              leftIcon={<ArrowLeftRight size={17} color={Colors.primary} strokeWidth={2} />}
            />
          ) : null}
          <Button
            label={t('logOut')}
            variant="outline"
            loading={signingOut}
            disabled={switching}
            onPress={() => void logOut()}
            leftIcon={<LogOut size={17} color={Colors.danger} strokeWidth={2} />}
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + 116 },
      ]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{t(title)}</Text>
          {home && profile?.fullName ? <Text style={styles.name}>{profile.fullName}</Text> : null}
        </View>
        {home ? (
          <Pressable
            onPress={() => void logOut()}
            disabled={signingOut || switching}
            style={styles.logoutCircleBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('logOut')}>
            {signingOut ? (
              <ActivityIndicator size="small" color={Colors.danger} />
            ) : (
              <LogOut size={18} color={Colors.danger} strokeWidth={2} />
            )}
          </Pressable>
        ) : null}
      </View>

      {failed ? <StatusBanner message={t('directActionFailed')} tone="error" /> : null}
      {switchFailed ? <StatusBanner message={t('authSaveRoleError')} tone="error" /> : null}
      {saved ? <StatusBanner message={t('directActionSaved')} tone="success" /> : null}

      {home && profile?.canReturnToCustomer ? (
        <Button
          label={t('returnToCustomerAccount')}
          variant="outline"
          loading={switching}
          disabled={signingOut}
          onPress={() => void returnToCustomer()}
        />
      ) : null}

      {application?.failed ? (
        <>
          <StatusBanner
            message={t(
              application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed'
            )}
          />
          <Button label={t('retry')} variant="outline" onPress={() => void application.refresh()} />
        </>
      ) : null}

      {home && application?.data === null ? (
        <Card surface="secondary" radius="lg" padding="lg" style={styles.missingCard}>
          <View style={styles.missingRow}>
            <Wrench size={20} color={Colors.primaryBright} />
            <Text style={styles.missingText}>{t('workerRecordUnavailable')}</Text>
          </View>
          <Button label={t('workerCompleteProfile')} onPress={() => setEditing(null)} />
        </Card>
      ) : null}

      {home && worker?.verification === 'approved' ? (
        <View style={styles.approvedCard}>
          <View style={styles.approvedTopRow}>
            <View style={styles.approvedBadge}>
              <BadgeCheck size={14} color={Colors.success} strokeWidth={2.4} />
              <Text style={styles.approvedBadgeText}>{t('workerVerifiedBadge')}</Text>
            </View>
            <Pressable
              onPress={() => {
                hapticLight();
                setSaved(false);
                setEditing(worker);
              }}
              style={styles.editMiniBtn}>
              <Edit3 size={13} color={Colors.primaryBright} />
              <Text style={styles.editMiniText}>{t('editProfileBtn')}</Text>
            </Pressable>
          </View>
          <View style={styles.approvedCopyRow}>
            <ShieldCheck size={20} color={Colors.success} strokeWidth={2} />
            <View style={styles.headerCopy}>
              <Text style={styles.approvedTitle}>{t('workerReadyTitle')}</Text>
              <Text style={styles.approvedSub}>{t('workerReadySub')}</Text>
            </View>
          </View>
        </View>
      ) : null}

      {worker?.verification === 'approved' ? (
        <>
          {home ? <Text style={styles.sectionTitle}>{t('directIncoming')}</Text> : null}
          <DirectBookingList list={list} chat={chat} showEmpty />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  centerRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  centeredPageContent: {
    flexGrow: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  glowAuraWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: Spacing.sm,
  },
  glowSvgWrap: {
    position: 'absolute',
    width: 120,
    height: 120,
  },
  auraIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraIconPending: {
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
  },
  auraIconRejected: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
  },
  statusPageTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 25,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  statusPageSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xxl,
    lineHeight: 22,
  },
  fullWidth: {
    width: '100%',
  },
  fullWidthBanner: {
    width: '100%',
    marginBottom: Spacing.md,
  },
  processCard: {
    width: '100%',
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  processEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: Colors.textMuted,
  },
  processSteps: {
    gap: 4,
  },
  trackerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trackerDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackerDotDone: {
    borderColor: Colors.success,
    backgroundColor: Colors.success,
  },
  trackerDotActive: {
    borderColor: Colors.amber,
    backgroundColor: Colors.warningBg,
  },
  trackerDotError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  trackerLine: {
    width: 2,
    height: 14,
    backgroundColor: Colors.border,
    marginLeft: 10,
  },
  trackerTextDone: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.success,
  },
  trackerTextActive: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  trackerTextMuted: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textMuted,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  summaryKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    flexShrink: 0,
  },
  summaryValWrap: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  centeredActions: {
    width: '100%',
    gap: Spacing.md,
  },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  headerCopy: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h1,
    color: Colors.textPrimary,
  },
  name: {
    fontFamily: Typography.fonts.bodyRegular,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  logoutCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  missingCard: {
    gap: Spacing.md,
  },
  missingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  missingText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  approvedCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
    gap: Spacing.sm,
  },
  approvedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  approvedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  approvedBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: Colors.success,
  },
  editMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  editMiniText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primaryBright,
  },
  approvedCopyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  approvedTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  approvedSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
});
