import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  MessageSquare,
  Navigation,
  Star,
  User as UserIcon,
  Wallet,
  Wrench,
  X,
} from 'lucide-react-native';
import {
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDirectBookingAction, useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { ReviewWorkerSheet } from '@/components/marketplace/ReviewWorkerSheet';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { actOnBooking, getDirectBooking, submitBookingIssueReport } from '@/lib/directBookings';
import { hapticLight, hapticSuccess } from '@/utils/haptics';
import { formatDurationSummary, openGoogleMapsDirections } from '@/utils/locationCoords';
import { formatLkrMinorUnits } from '@/utils/validation';

export default function JobCompletionScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const id = Array.isArray(bookingId) ? bookingId[0] : bookingId;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();

  const read = useCallback(() => {
    if (!id) return Promise.resolve(null);
    return getDirectBooking(client, id);
  }, [client, id]);

  const { data, loading, failed, refreshing, refresh } = useFocusedBookingQuery(read, 7000);
  const { run, pending, feedback } = useDirectBookingAction(id ?? '', refresh);

  const [markingDone, setMarkingDone] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState('');
  const [sendingReport, setSendingReport] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [localReview, setLocalReview] = useState<{ rating: number; comment: string | null } | null>(null);

  const job = data?.job;
  const worker = profile?.role === 'worker';
  const latestQuote = data?.quotations?.[0];
  const validQuote = latestQuote?.decision === 'declined' ? undefined : latestQuote;

  const startEvent = useMemo(
    () => data?.events.find((e) => e.action === 'start_work'),
    [data?.events]
  );
  const finishEvent = useMemo(
    () => data?.events.find((e) => e.action === 'finish_work'),
    [data?.events]
  );

  const timeTakenLabel = useMemo(
    () =>
      formatDurationSummary(
        validQuote?.duration_minutes,
        startEvent?.created_at,
        finishEvent?.created_at ?? null
      ),
    [finishEvent?.created_at, startEvent?.created_at, validQuote?.duration_minutes]
  );

  const totalMinor = useMemo(() => {
    if (data?.payment?.total_minor_units != null) return data.payment.total_minor_units;
    if (validQuote?.total_lkr != null) return Math.round(validQuote.total_lkr * 100);
    return null;
  }, [data?.payment?.total_minor_units, validQuote?.total_lkr]);

  const partyName = worker
    ? data?.customer_profile?.full_name || t('directCustomer')
    : data?.worker_profile?.full_name || job?.request_worker_name || '';
  const partyAvatar = worker
    ? data?.customer_profile?.avatar_url
    : data?.worker_profile?.avatar_url;

  const isWorkerInProgress = Boolean(worker && job?.status === 'in_progress');
  const isWorkerWaitingConfirm = Boolean(worker && job?.status === 'awaiting_customer_confirmation');
  const isCustomerConfirming = Boolean(!worker && job?.status === 'awaiting_customer_confirmation');
  const isAwaitingBalance = job?.status === 'awaiting_balance';
  const isFullyCompleted = job?.status === 'completed';

  const heroTitle = isWorkerInProgress
    ? t('workerWorkDoneHeroTitle')
    : isWorkerWaitingConfirm
      ? t('workerAwaitingDoneHeroTitle')
      : t('customerWorkDoneHeroTitle');

  const heroSub = isWorkerInProgress
    ? t('workerWorkDoneHeroSub')
    : isWorkerWaitingConfirm
      ? t('workerAwaitingDoneHeroSub')
      : t('customerWorkDoneHeroSub');

  async function handleWorkerFinish() {
    if (!id || markingDone) return;
    hapticLight();
    setMarkingDone(true);
    try {
      const ok = await run('finish_work', {});
      if (ok) {
        hapticSuccess();
        try {
          await actOnBooking(client, id, randomUUID(), 'send_message', {
            content: t('workerChatWorkDoneMessage'),
          });
        } catch {
          // Completion succeeded even if notification chat message had a transient hiccup.
        }
        await refresh(true);
      }
    } finally {
      setMarkingDone(false);
    }
  }

  async function handleCustomerConfirm() {
    if (!id || markingDone) return;
    hapticLight();
    setMarkingDone(true);
    try {
      const ok = await run('confirm_work', {});
      if (ok) {
        hapticSuccess();
        await refresh(true);
      }
    } finally {
      setMarkingDone(false);
    }
  }

  async function handleSendIssueReport() {
    const body = reportText.trim();
    if (!id || !body || sendingReport) return;
    Keyboard.dismiss();
    setSendingReport(true);
    try {
      await submitBookingIssueReport(
        client,
        id,
        randomUUID(),
        t('reportReasonDispute'),
        body
      );
      setReportText('');
      setReportOpen(false);
      router.push({ pathname: '/chat/[id]', params: { id, direct: '1' } });
    } finally {
      setSendingReport(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else if (id) {
      router.replace({ pathname: '/booking-detail', params: { requestId: id } });
    } else {
      router.replace(worker ? '/(worker)/jobs' : '/(tabs)/bookings');
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={goBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={t('back')}>
          <ArrowLeft size={20} color={Colors.textPrimary} />
        </Pressable>
        <Text numberOfLines={1} style={styles.topTitle}>
          {isWorkerInProgress ? t('completeJobPageTitle') : t('jobCompletedPageTitle')}
        </Text>
        <View style={styles.topSpacer} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ConstructionLoader message={t('loadingText')} />
        </View>
      ) : failed || !job ? (
        <View style={styles.center}>
          <StatusBanner message={t('directReadFailed')} tone="error" />
          <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => void refresh(true)} />
            }
            showsVerticalScrollIndicator={false}>
            {/* HERO CHECKMARK + STATUS */}
            <View style={styles.heroCenter}>
              <View
                style={[
                  styles.heroRingOuter,
                  isWorkerWaitingConfirm && { backgroundColor: Colors.warningBg },
                  isWorkerInProgress && { backgroundColor: Colors.surfaceTint },
                ]}>
                <View
                  style={[
                    styles.heroRingInner,
                    isWorkerWaitingConfirm && { borderColor: Colors.amber },
                    isWorkerInProgress && { borderColor: Colors.primaryBright },
                  ]}>
                  {isWorkerWaitingConfirm ? (
                    <Clock size={26} color={Colors.amber} strokeWidth={2.3} />
                  ) : (
                    <CheckCircle2
                      size={28}
                      color={isWorkerInProgress ? Colors.primaryBright : Colors.success}
                      strokeWidth={2.4}
                    />
                  )}
                </View>
              </View>

              <Text style={styles.heroTitle}>{heroTitle}</Text>
              <Text style={styles.heroSub}>{heroSub}</Text>
            </View>

            {/* MUTUAL CONFIRMATION INFO BANNER */}
            {isWorkerInProgress || isWorkerWaitingConfirm || isCustomerConfirming ? (
              <View style={styles.infoBox}>
                <Info size={16} color={Colors.primary} style={styles.infoIcon} />
                <Text style={styles.infoText}>{t('bothWorkDoneInfo')}</Text>
              </View>
            ) : null}

            {feedback ? (
              <StatusBanner
                message={t(feedback.message)}
                tone={feedback.error ? 'error' : 'success'}
              />
            ) : null}

            {/* SERVICE SUMMARY CARD */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryEyebrow}>{t('serviceSummaryEyebrow')}</Text>

              <View style={styles.summaryRow}>
                <View style={styles.summaryIconCircle}>
                  <Wrench size={16} color={Colors.primaryBright} />
                </View>
                <View style={styles.summaryCopy}>
                  <Text style={styles.summaryLabel}>{t('serviceRowLabel')}</Text>
                  <Text style={styles.summaryValue}>{job.title}</Text>
                </View>
              </View>

              <View style={styles.summaryRow}>
                <View style={styles.summaryIconCircle}>
                  <Clock size={16} color={Colors.primary} />
                </View>
                <View style={styles.summaryCopy}>
                  <Text style={styles.summaryLabel}>{t('timeTakenLabel')}</Text>
                  <Text style={styles.summaryValue}>{timeTakenLabel}</Text>
                </View>
                {isWorkerInProgress ? (
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/job-timer', params: { bookingId: job.id } });
                    }}
                    style={styles.partyIconBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Live Timer">
                    <Clock size={15} color={Colors.primary} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.summaryRow}>
                <View style={styles.summaryIconCircle}>
                  <MapPin size={16} color={Colors.secondary} />
                </View>
                <View style={styles.summaryCopy}>
                  <Text style={styles.summaryLabel}>{t('serviceLocationEyebrow')}</Text>
                  <Text numberOfLines={2} style={styles.summaryValue}>
                    {data.address ? `${job.area} · ${data.address}` : job.area}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.totalRow}>
                <View style={styles.totalLeft}>
                  <Text style={styles.totalUpper}>{t('totalPriceUpper')}</Text>
                  <Text style={styles.totalHint}>{t('includesMaterialsLabor')}</Text>
                </View>
                <Text style={styles.totalAmount}>
                  {totalMinor !== null ? formatLkrMinorUnits(totalMinor, `${language}-LK`) : '—'}
                </Text>
              </View>
            </View>

            {/* SERVICED BY / CUSTOMER CARD */}
            <View style={styles.partyCard}>
              <View style={styles.partyAvatar}>
                {partyAvatar ? (
                  <Image source={{ uri: partyAvatar }} style={styles.partyAvatarImg} contentFit="cover" />
                ) : (
                  <UserIcon size={20} color={Colors.primary} />
                )}
              </View>
              <View style={styles.partyMeta}>
                <Text style={styles.partyLabel}>
                  {worker ? t('customerForLabel') : t('servicedByLabel')}
                </Text>
                <Text numberOfLines={1} style={styles.partyName}>
                  {partyName}
                </Text>
              </View>
              <View style={styles.partyActions}>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/chat/[id]', params: { id: job.id, direct: '1' } });
                  }}
                  style={styles.partyIconBtn}
                  accessibilityLabel={t('openChat')}>
                  <MessageSquare size={16} color={Colors.textPrimary} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    void openGoogleMapsDirections(job.area, data.address);
                  }}
                  style={styles.partyIconBtn}
                  accessibilityLabel={t('openDirectionsMaps')}>
                  <Navigation size={16} color={Colors.primaryBright} />
                </Pressable>
              </View>
            </View>
          </ScrollView>

          {/* STICKY BOTTOM CTA BAR */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}>
            {isWorkerInProgress ? (
              <Button
                label={t('markWorkAsDoneBtn')}
                loading={markingDone || pending === 'finish_work'}
                disabled={Boolean(pending) || markingDone}
                leftIcon={<CheckCircle2 size={18} color={Colors.textInverse} />}
                onPress={() => void handleWorkerFinish()}
                style={styles.darkDoneBtn}
              />
            ) : null}

            {isWorkerWaitingConfirm ? (
              <>
                <View style={styles.markedDonePill}>
                  <CheckCircle2 size={16} color={Colors.success} />
                  <Text style={styles.markedDoneText}>{t('workDoneByYouBadge')}</Text>
                </View>
                <Button
                  label={t('openChat')}
                  variant="outline"
                  leftIcon={<MessageSquare size={17} color={Colors.primary} />}
                  onPress={() =>
                    router.push({ pathname: '/chat/[id]', params: { id: job.id, direct: '1' } })
                  }
                />
              </>
            ) : null}

            {isCustomerConfirming ? (
              <>
                <Button
                  label={t('markWorkAsDoneBtn')}
                  loading={markingDone || pending === 'confirm_work'}
                  disabled={Boolean(pending) || markingDone}
                  leftIcon={<CheckCircle2 size={18} color={Colors.textInverse} />}
                  onPress={() => void handleCustomerConfirm()}
                  style={styles.darkDoneBtn}
                />
                <Button
                  label={t('reportAnIssueBtn')}
                  variant="outline"
                  disabled={Boolean(pending) || markingDone}
                  leftIcon={<AlertTriangle size={16} color={Colors.danger} />}
                  onPress={() => {
                    hapticLight();
                    setReportOpen(true);
                  }}
                  style={styles.reportBtn}
                />
              </>
            ) : null}

            {!worker && isAwaitingBalance ? (
              <Button
                label={t('directPayBalance')}
                leftIcon={<Wallet size={17} color={Colors.textInverse} />}
                onPress={() =>
                  router.push({
                    pathname: '/booking-detail',
                    params: { requestId: job.id, payment: 'balance' },
                  })
                }
              />
            ) : null}

            {!worker && (isAwaitingBalance || isFullyCompleted) ? (
              data.review || localReview ? (
                <View style={styles.markedDonePill}>
                  <Star size={15} color={Colors.amber} fill={Colors.amber} />
                  <Text style={styles.markedDoneText}>
                    {t('ratedLabel')} ★ {(data.review ?? localReview)!.rating}
                  </Text>
                </View>
              ) : (
                <Button
                  label={t('tapToRateWorker')}
                  leftIcon={<Star size={16} color={Colors.textInverse} />}
                  onPress={() => {
                    hapticLight();
                    setReviewOpen(true);
                  }}
                />
              )
            ) : null}

            {(worker && (isAwaitingBalance || isFullyCompleted)) ||
            (!worker && isFullyCompleted) ? (
              <Button
                label={t('directRequestDetails')}
                variant="outline"
                onPress={() =>
                  router.push({ pathname: '/booking-detail', params: { requestId: job.id } })
                }
              />
            ) : null}
          </View>
        </>
      )}

      {job && !worker ? (
        <ReviewWorkerSheet
          visible={reviewOpen}
          jobId={job.id}
          workerName={data?.worker_profile?.full_name || job.request_worker_name}
          workerAvatar={data?.worker_profile?.avatar_url}
          workerRole={data?.worker_profile?.category_name}
          verified={Boolean(data?.worker_profile?.is_verified)}
          onClose={() => setReviewOpen(false)}
          onSubmitted={(review) => {
            setLocalReview(review);
            void refresh(true);
          }}
        />
      ) : null}

      {/* Report Issue Sheet */}
      <BottomSheetModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        avoidKeyboard>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t('reportIssueSheetTitle')}</Text>
          <Pressable onPress={() => setReportOpen(false)} style={styles.backBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.sheetBody}>
          <Text style={styles.sheetHint}>{t('reportIssueHint')}</Text>
          <Input
            label={t('issueReportDetailsLabel')}
            value={reportText}
            onChangeText={setReportText}
            placeholder={t('issueReportDetailsPlaceholder')}
            maxLength={1000}
            multiline
          />
          <Button
            label={t('sendIssueReportBtn')}
            variant="danger"
            loading={sendingReport}
            disabled={!reportText.trim() || sendingReport}
            onPress={() => void handleSendIssueReport()}
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  topSpacer: { width: 38 },
  scrollContent: {
    padding: Spacing.xl,
    gap: Spacing.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  heroCenter: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  heroRingOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRingInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.background,
    borderWidth: 2,
    borderColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    lineHeight: 28,
    color: Colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  heroSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  infoIcon: { marginTop: 2 },
  infoText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  summaryCard: {
    padding: Spacing.lg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  summaryEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  summaryIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  summaryLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 2,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  totalLeft: { gap: 2, flex: 1 },
  totalUpper: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 11.5,
    letterSpacing: 0.5,
    color: Colors.textSecondary,
  },
  totalHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  totalAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
  partyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  partyAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  partyAvatarImg: { width: '100%', height: '100%' },
  partyMeta: { flex: 1, minWidth: 0, gap: 1 },
  partyLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  partyName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  partyActions: { flexDirection: 'row', gap: 8 },
  partyIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  darkDoneBtn: {
    backgroundColor: '#0F172A',
  },
  reportBtn: {
    borderColor: Colors.borderError,
  },
  markedDonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  markedDoneText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.success,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  sheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  sheetHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
});
