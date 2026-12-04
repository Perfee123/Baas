import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  Check,
  ChevronRight,
  CreditCard,
  Download,
  MapPin,
  MessageSquare,
  RotateCcw,
  Star,
  Tag,
  X,
  XCircle,
} from 'lucide-react-native';
import { BookingStageTracker } from '@/components/marketplace/BookingStageTracker';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { HomeMap } from '@/components/ui/HomeMap';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { COLOMBO_REGION, Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { DirectBookingDetails } from '@/components/marketplace/DirectBookingDetails';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSuccess, hapticWarning } from '@/utils/haptics';
import { shareJobInvoicePdf } from '@/utils/pdfGenerator';
import { formatLkr } from '@/utils/validation';

export default function BookingDetailScreen() {
  const { requestId, payment } = useLocalSearchParams<{ requestId?: string; payment?: string }>();
  const { profile } = useAuth();
  if (requestId || profile?.role === 'worker') {
    return <DirectBookingDetails id={requestId ?? ''} initialPayment={payment === 'deposit' || payment === 'balance' ? payment : undefined} />;
  }
  return <DemoBookingDetailScreen />;
}

function DemoBookingDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobId } = useLocalSearchParams<{ jobId?: string }>();
  const { t } = useLanguage();
  const { jobs, threads, cancelBooking } = useAppState();

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const job = useMemo(
    () => jobs.find((j) => j.id === jobId) ?? null,
    [jobId, jobs]
  );

  const linkedThread = useMemo(() => {
    if (!job) return undefined;
    return threads.find((tr) => tr.jobId === job.id || tr.workerId === job.workerId);
  }, [job, threads]);

  const approvalItems = useMemo(
    () =>
      linkedThread?.messages
        .slice()
        .reverse()
        .find((m) => m.type === 'approval_card' && m.approval)?.approval?.items,
    [linkedThread]
  );

  if (!job) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <ScreenHeader title={t('bookingDetailsTitle')} />
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>{t('noJobsTitle')}</Text>
          <Button label={t('back')} onPress={() => router.back()} fullWidth={false} />
        </View>
      </View>
    );
  }

  const isCompleted = job.status === 'completed';
  const isCancelled = job.status === 'cancelled';
  const isActive = !isCompleted && !isCancelled;
  const isPaid = job.paymentStatus === 'paid' || job.paymentStatus === 'cash_deposited';

  const baseLabor = job.hourlyRateLkr * job.estimatedHours;
  const materials =
    approvalItems && approvalItems.length > 0
      ? approvalItems.reduce((s, it) => s + it.priceLkr, 0)
      : job.upfrontMaterialLkr;
  const subtotal = baseLabor + materials + job.priorityBoostLkr;
  const tax = Math.round(subtotal * 0.05);
  const tip = job.tipLkr ?? 0;
  const total = subtotal + tax + tip;

  const badgeBg = isCancelled
    ? Colors.dangerBg
    : isCompleted
      ? Colors.surfaceMuted
      : job.status === 'in_progress' || job.status === 'accepted'
        ? Colors.successBg
        : Colors.surfaceTint;
  const badgeColor = isCancelled
    ? Colors.danger
    : isCompleted
      ? Colors.textSecondary
      : job.status === 'in_progress' || job.status === 'accepted'
        ? Colors.success
        : Colors.primaryBright;
  const badgeLabel = isCancelled
    ? job.cancelledBy === 'worker'
      ? t('cancelledByProBadge')
      : t('cancelledBadge')
    : isCompleted
      ? t('completedStatus')
      : job.status === 'in_progress'
        ? t('activeStatus')
        : t('pendingStatus');

  const handleOpenChat = () => {
    hapticLight();
    if (linkedThread) {
      router.push({ pathname: '/chat/[id]', params: { id: linkedThread.id } });
    } else {
      router.push('/(tabs)/chats');
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    hapticLight();
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      const res = await shareJobInvoicePdf(job, approvalItems);
      if (res.error) {
        setPdfError(res.error);
      } else {
        setPdfDone(true);
        hapticSuccess();
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmCancel = () => {
    hapticWarning();
    cancelBooking(job.id);
    setCancelConfirmOpen(false);
  };

  const initials = job.workerName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={isCompleted || isCancelled ? t('completedDetailsTitle') : t('bookingDetailsTitle')}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 36 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Title & Status */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopLine}>
            <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.statusBadgeText, { color: badgeColor }]}>{badgeLabel}</Text>
            </View>
            <Text style={styles.invoiceIdTag}>
              #{job.id.slice(-6).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.heroTitle}>{job.title}</Text>
          <View style={styles.heroMetaRow}>
            <View style={styles.metaChip}>
              <Tag size={12} color={Colors.primary} />
              <Text style={styles.metaChipText}>{job.categoryName}</Text>
            </View>
            <View style={styles.metaChip}>
              <Calendar size={12} color={Colors.primary} />
              <Text style={styles.metaChipText}>
                {job.scheduledDateLabel} • {job.scheduledTimeLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Cancelled Notice Banner */}
        {isCancelled ? (
          <View style={styles.cancelledBanner}>
            <View style={styles.cancelledIcon}>
              <AlertTriangle size={18} color={Colors.danger} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cancelledTitle}>
                {job.cancelledBy === 'worker' ? t('cancelledByProTitle') : t('cancelledByYouTitle')}
              </Text>
              <Text style={styles.cancelledBody}>
                {job.cancellationReason || t('cancelledDefaultReason')}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Live 4-Stage Tracker for Active Bookings */}
        {isActive ? (
          <BookingStageTracker job={job} thread={linkedThread} />
        ) : null}

        {/* Assigned Pro Card */}
        {job.workerId ? (
          <Pressable
            onPress={() => {
              hapticLight();
              router.push({ pathname: '/worker/[id]', params: { id: job.workerId! } });
            }}
            style={({ pressed }) => [styles.workerCard, pressed && { opacity: 0.9 }]}>
            <View style={styles.avatarWrap}>
              <Text style={styles.avatarInitials}>{initials || 'BP'}</Text>
              {job.workerAvatar ? (
                <Image
                  source={{ uri: job.workerAvatar }}
                  style={styles.avatarImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : null}
            </View>
            <View style={styles.workerMeta}>
              <View style={styles.workerNameRow}>
                <Text numberOfLines={1} style={styles.workerName}>
                  {job.workerName}
                </Text>
                <BadgeCheck size={15} color={Colors.primaryBright} />
              </View>
              <Text numberOfLines={1} style={styles.workerRole}>
                {job.workerRole} • {formatLkr(job.hourlyRateLkr)}{t('perHr')}
              </Text>
            </View>
            <View style={styles.profileLinkChip}>
              <Text style={styles.profileLinkText}>{t('profileShort')}</Text>
              <ChevronRight size={13} color={Colors.primary} />
            </View>
          </Pressable>
        ) : null}

        {/* Description & Location */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionEyebrow}>{t('serviceDetailsEyebrow')}</Text>
          <Text style={styles.descText}>{job.description}</Text>

          <View style={styles.addressRow}>
            <MapPin size={15} color={Colors.primary} />
            <Text style={styles.addressText}>{job.address}</Text>
          </View>

          <HomeMap
            address={job.address}
            latitude={COLOMBO_REGION.latitude}
            longitude={COLOMBO_REGION.longitude}
            height={118}
            showAddressChip={false}
          />

          {job.photoUrls.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photosRow}>
              {job.photoUrls.map((uri, i) => (
                <Image
                  key={`${uri}-${i}`}
                  source={{ uri }}
                  style={styles.attachedPhoto}
                  contentFit="cover"
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Review Summary if submitted */}
        {isCompleted && job.reviewSubmitted ? (
          <View style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.sectionEyebrow}>{t('yourReviewLabel')}</Text>
              <View style={styles.starsRow}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    size={13}
                    color={Colors.amber}
                    fill={i < (job.reviewRating ?? 5) ? Colors.amber : 'none'}
                  />
                ))}
              </View>
            </View>
            <Text style={styles.reviewComment}>
              {job.reviewComment || t('ratedCompletedFallback')}
            </Text>
            {tip > 0 ? (
              <Text style={styles.reviewTip}>
                +{formatLkr(tip)} {t('tipSuffix')}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Itemized Invoice Breakdown */}
        {!isCancelled ? (
          <View style={styles.invoiceCard}>
            <View style={styles.invoiceHeader}>
              <Text style={styles.sectionEyebrow}>{t('itemizedInvoiceEyebrow')}</Text>
              <View style={[styles.payPill, isPaid && styles.payPillPaid]}>
                <Text style={[styles.payPillText, isPaid && styles.payPillTextPaid]}>
                  {job.paymentStatus === 'paid'
                    ? t('paidViaCard')
                    : job.paymentStatus === 'cash_deposited'
                      ? t('cashSettlement')
                      : t('paymentPending')}
                </Text>
              </View>
            </View>

            <View style={styles.invRow}>
              <Text style={styles.invKey}>
                {t('baseRateLabel')} ({job.estimatedHours} {t('hrsUnit')} ×{' '}
                {formatLkr(job.hourlyRateLkr)})
              </Text>
              <Text style={styles.invVal}>{formatLkr(baseLabor)}</Text>
            </View>

            {approvalItems && approvalItems.length > 0 ? (
              approvalItems.map((it) => (
                <View key={it.name} style={styles.invRow}>
                  <Text style={styles.invKey}>{it.name}</Text>
                  <Text style={styles.invVal}>{formatLkr(it.priceLkr)}</Text>
                </View>
              ))
            ) : job.upfrontMaterialLkr > 0 ? (
              <View style={styles.invRow}>
                <Text style={styles.invKey}>{t('approvedMaterialsLabel')}</Text>
                <Text style={styles.invVal}>{formatLkr(job.upfrontMaterialLkr)}</Text>
              </View>
            ) : null}

            {job.priorityBoostLkr > 0 ? (
              <View style={styles.invRow}>
                <Text style={styles.invKey}>{t('priorityBoostLabel')}</Text>
                <Text style={styles.invVal}>{formatLkr(job.priorityBoostLkr)}</Text>
              </View>
            ) : null}

            <View style={styles.invRow}>
              <Text style={styles.invKey}>{t('taxLevy5Label')}</Text>
              <Text style={styles.invVal}>{formatLkr(tax)}</Text>
            </View>

            {tip > 0 ? (
              <View style={styles.invRow}>
                <Text style={styles.invKey}>{t('tipLabel')}</Text>
                <Text style={styles.invVal}>{formatLkr(tip)}</Text>
              </View>
            ) : null}

            <View style={styles.invDivider} />

            <View style={styles.invRow}>
              <Text style={styles.invTotalKey}>
                {isPaid ? t('totalSettledLabel') : t('totalEstimateLabel')}
              </Text>
              <Text style={styles.invTotalVal}>{formatLkr(total)}</Text>
            </View>
          </View>
        ) : null}

        {pdfError ? <Text style={styles.pdfErrorText}>{pdfError}</Text> : null}

        {/* Actions */}
        <View style={styles.actionsWrap}>
          {job.workerId && !isCancelled ? (
            <Button
              label={t('openChat')}
              leftIcon={<MessageSquare size={17} color={Colors.textInverse} />}
              onPress={handleOpenChat}
            />
          ) : null}

          {isActive && !isPaid && job.bookingType === 'direct' ? (
            <Button
              label={t('proceedToCheckout')}
              variant="outline"
              leftIcon={<CreditCard size={17} color={Colors.primary} />}
              onPress={() =>
                router.push({ pathname: '/checkout', params: { jobId: job.id } })
              }
            />
          ) : null}

          {!isCancelled && (isPaid || isCompleted) ? (
            <Pressable
              onPress={() => void handleDownloadPdf()}
              disabled={downloadingPdf}
              style={[
                styles.pdfActionBtn,
                pdfDone && styles.pdfActionBtnDone,
              ]}>
              {downloadingPdf ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : pdfDone ? (
                <Check size={17} color={Colors.success} strokeWidth={2.4} />
              ) : (
                <Download size={17} color={Colors.primary} strokeWidth={2.2} />
              )}
              <Text style={[styles.pdfActionText, pdfDone && { color: Colors.success }]}>
                {downloadingPdf
                  ? t('creatingPdfFull')
                  : pdfDone
                    ? t('doneLabel')
                    : t('downloadPdfBtn')}
              </Text>
            </Pressable>
          ) : null}

          {(isCompleted || isCancelled) && job.workerId ? (
            <Button
              label={t('rebook')}
              variant="outline"
              leftIcon={<RotateCcw size={16} color={Colors.primary} />}
              onPress={() =>
                router.push({ pathname: '/book-service', params: { workerId: job.workerId! } })
              }
            />
          ) : null}

          {isActive && job.bookingType === 'direct' ? (
            <Pressable
              onPress={() => {
                hapticWarning();
                setCancelConfirmOpen(true);
              }}
              style={styles.cancelBookingBtn}>
              <XCircle size={16} color={Colors.danger} />
              <Text style={styles.cancelBookingText}>{t('cancelBookingBtn')}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <BottomSheetModal
        visible={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        sheetStyle={styles.cancelSheet}>
        <View style={styles.cancelSheetHeader}>
          <Text style={styles.cancelSheetTitle}>{t('cancelBookingConfirmTitle')}</Text>
          <Pressable
            onPress={() => setCancelConfirmOpen(false)}
            style={styles.cancelSheetClose}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <Text style={styles.cancelSheetBody}>{t('cancelBookingConfirmBody')}</Text>
        <View style={styles.cancelSheetBtns}>
          <Button
            label={t('keepBookingBtn')}
            variant="outline"
            fullWidth={false}
            style={{ flex: 1 }}
            onPress={() => setCancelConfirmOpen(false)}
          />
          <Button
            label={t('cancelBookingBtn')}
            variant="danger"
            fullWidth={false}
            style={{ flex: 1 }}
            onPress={handleConfirmCancel}
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.xxl,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  scrollContent: {
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  heroCard: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  heroTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
  },
  invoiceIdTag: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textMuted,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  metaChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  cancelledIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelledTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.danger,
    marginBottom: 2,
  },
  cancelledBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  workerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  avatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.primary,
  },
  avatarImg: {
    ...StyleSheet.absoluteFillObject,
  },
  workerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  workerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  workerRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  profileLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  profileLinkText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  sectionCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  sectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  descText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  addressText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  photosRow: {
    gap: Spacing.sm,
  },
  attachedPhoto: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
  },
  reviewCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    backgroundColor: Colors.warningBg,
    gap: Spacing.xs,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 3,
  },
  reviewComment: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  reviewTip: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.success,
  },
  invoiceCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  invoiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  payPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  payPillPaid: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  payPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.amber,
  },
  payPillTextPaid: {
    color: Colors.success,
  },
  invRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  invKey: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  invVal: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  invDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  invTotalKey: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  invTotalVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.primary,
  },
  pdfErrorText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
    textAlign: 'center',
  },
  actionsWrap: {
    gap: Spacing.sm,
  },
  pdfActionBtn: {
    height: 50,
    borderRadius: Radii.pill,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pdfActionBtnDone: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  pdfActionText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  cancelBookingBtn: {
    height: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.dangerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cancelBookingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.danger,
  },
  cancelSheet: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  cancelSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cancelSheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  cancelSheetClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelSheetBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  cancelSheetBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
