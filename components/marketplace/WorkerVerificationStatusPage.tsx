import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  Check,
  Clock,
  Edit3,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react-native';
import {
  WorkerRegistrationForm,
  type WorkerApplication,
} from '@/components/auth/WorkerRegistrationForm';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getWorkerExtendedDetails, type WorkerExtendedDetails } from '@/lib/workerPrefs';
import { hapticLight } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';

function AnimatedStatusAura({ tone }: { tone: 'pending' | 'rejected' }) {
  const pulse = useSharedValue(0.96);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.96, { duration: 1500, easing: Easing.inOut(Easing.ease) })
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

/**
 * Full-screen verification status view for pending or rejected worker applications,
 * including the 3-step verification tracker, profile summary, admin messages modal,
 * edit action, and customer-switch option.
 */
export function WorkerVerificationStatusPage({
  worker,
  onRefresh,
}: {
  worker: WorkerApplication;
  onRefresh: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { profile, setRole } = useAuth();
  const { categories } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [checkingMessages, setCheckingMessages] = useState(false);
  const [messagesChecked, setMessagesChecked] = useState(false);
  const [localExtended, setLocalExtended] = useState<WorkerExtendedDetails | null>(null);

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    void getWorkerExtendedDetails(profile.id).then((res) => {
      if (active) setLocalExtended(res);
    });
    return () => {
      active = false;
    };
  }, [profile?.id, editing, worker]);

  const workerCategories = useMemo(() => {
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

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCheckMessages() {
    hapticLight();
    setCheckingMessages(true);
    setMessagesChecked(false);
    try {
      await onRefresh();
      setMessagesChecked(true);
    } finally {
      setCheckingMessages(false);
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

  if (editing) {
    return (
      <WorkerRegistrationForm
        application={worker}
        bottomPadding={insets.bottom + 108}
        onBack={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          setSaved(true);
          void onRefresh();
        }}
      />
    );
  }

  const displayPlaces =
    worker.work_places && worker.work_places.length > 0
      ? worker.work_places
      : localExtended?.workPlaces && localExtended.workPlaces.length > 0
        ? localExtended.workPlaces
        : worker.location_area
          ? [worker.location_area]
          : [];

  const tradesDisplay =
    workerCategories.length > 0
      ? workerCategories.map((c) => getCategoryLabel(c.slug, c.name, language)).join(', ')
      : t('workerAccount');

  const isPending = worker.verification === 'pending';
  const adminNote = worker.admin_review_note?.trim() || '';
  const adminReviewedLabel = worker.admin_reviewed_at
    ? new Date(worker.admin_reviewed_at).toLocaleString(`${language}-LK`, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Colombo',
      })
    : null;

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.centeredPageContent,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 116 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={Colors.primaryBright}
            onRefresh={() => void handleRefresh()}
          />
        }>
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
        {switchFailed ? (
          <View style={styles.fullWidthBanner}>
            <StatusBanner message={t('authSaveRoleError')} tone="error" />
          </View>
        ) : null}

        {adminNote ? (
          <View style={styles.fullWidth}>
            <View
              style={[
                styles.adminNoteCard,
                !isPending && styles.adminNoteCardRejected,
              ]}>
              <View style={styles.adminNoteHeader}>
                <Text style={styles.adminNoteTitle}>{t('workerAdminMessageTitle')}</Text>
                {adminReviewedLabel ? (
                  <Text style={styles.adminNoteDate}>{adminReviewedLabel}</Text>
                ) : null}
              </View>
              <Text style={styles.adminNoteBody}>{adminNote}</Text>
            </View>
          </View>
        ) : null}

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
            label={t(adminNote ? 'workerFixAndResubmitBtn' : 'editProfileBtn')}
            onPress={() => {
              setSaved(false);
              setEditing(true);
            }}
            leftIcon={<Edit3 size={17} color={Colors.textInverse} strokeWidth={2.2} />}
          />
          <Button
            label={t('workerCheckMessagesBtn')}
            variant="outline"
            onPress={() => {
              hapticLight();
              setMessagesChecked(false);
              setMessagesOpen(true);
              void handleCheckMessages();
            }}
            leftIcon={<Mail size={17} color={Colors.primary} strokeWidth={2.1} />}
            rightIcon={adminNote ? <View style={styles.unreadDot} /> : undefined}
          />
          {profile?.canReturnToCustomer ? (
            <Button
              label={t('returnToCustomerAccount')}
              variant="outline"
              loading={switching}
              onPress={() => void returnToCustomer()}
              leftIcon={<ArrowLeftRight size={17} color={Colors.primary} strokeWidth={2} />}
            />
          ) : null}
        </View>
      </ScrollView>

      <BottomSheetModal
        visible={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        bottomInsetPadding={Spacing.lg}>
        <View style={styles.sheetDragWrap}>
          <View style={styles.sheetDragHandle} />
        </View>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t('workerAdminMessageTitle')}</Text>
          <View style={styles.sheetHeaderActions}>
            <Pressable
              onPress={() => {
                hapticLight();
                void handleCheckMessages();
              }}
              disabled={checkingMessages}
              style={[styles.iconActionBtn, checkingMessages && { opacity: 0.5 }]}
              hitSlop={8}
              accessibilityLabel={t('workerRefreshMessagesBtn')}>
              <RefreshCw size={16} color={Colors.primary} strokeWidth={2.1} />
            </Pressable>
            <Pressable
              onPress={() => setMessagesOpen(false)}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityLabel={t('close')}>
              <X size={18} color={Colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.sheetBody}>
          {messagesChecked ? (
            <StatusBanner message={t('workerMessagesChecked')} tone="success" />
          ) : null}

          {adminNote ? (
            <View
              style={[
                styles.modalMessageBox,
                !isPending && styles.modalMessageBoxRejected,
              ]}>
              <View style={styles.adminNoteHeader}>
                <Text style={styles.adminNoteTitle}>{t('workerAdminMessageTitle')}</Text>
                {adminReviewedLabel ? (
                  <Text style={styles.adminNoteDate}>{adminReviewedLabel}</Text>
                ) : null}
              </View>
              <Text style={styles.adminNoteBody}>{adminNote}</Text>
            </View>
          ) : (
            <View style={styles.modalEmptyBox}>
              <Mail size={24} color={Colors.textMuted} strokeWidth={1.8} />
              <Text style={styles.modalEmptyText}>{t('workerNoAdminMessages')}</Text>
            </View>
          )}

          {adminNote ? (
            <Button
              label={t('workerFixAndResubmitBtn')}
              onPress={() => {
                setMessagesOpen(false);
                setSaved(false);
                setEditing(true);
              }}
              leftIcon={<Edit3 size={16} color={Colors.textInverse} strokeWidth={2.1} />}
            />
          ) : null}
        </View>
      </BottomSheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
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
    maxWidth: 520,
  },
  fullWidthBanner: {
    width: '100%',
    maxWidth: 520,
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
    maxWidth: 520,
    gap: Spacing.md,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: Colors.amber,
  },
  adminNoteCard: {
    width: '100%',
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.amber,
    gap: 6,
    marginBottom: Spacing.lg,
  },
  adminNoteCardRejected: {
    borderLeftColor: Colors.danger,
  },
  adminNoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  adminNoteTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  adminNoteDate: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  adminNoteBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 21,
    color: Colors.textSecondary,
  },
  sheetDragWrap: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
    paddingBottom: 2,
  },
  sheetDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    flex: 1,
    marginRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  modalMessageBox: {
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.amber,
    gap: 6,
  },
  modalMessageBoxRejected: {
    borderLeftColor: Colors.danger,
  },
  modalEmptyBox: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modalEmptyText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 21,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
