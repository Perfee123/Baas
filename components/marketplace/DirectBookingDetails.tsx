import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Flag,
  Lock,
  MapPin,
  MapPinCheck,
  MessageCircle,
  MessageSquare,
  Navigation,
  Phone,
  Star,
  Timer,
  User as UserIcon,
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react-native';

import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { HomeMap } from '@/components/ui/HomeMap';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  bookingStatusLabel,
  getDirectBooking,
  getIssuePhotoUrls,
  listBookingMessages,
  type BookingPayload,
} from '@/lib/directBookings';
import type {
  DirectBookingAction,
  DirectBookingSnapshot,
  DirectBookingStatus,
  SimulatedPaymentStage,
} from '@/types/database';
import { hapticLight } from '@/utils/haptics';
import {
  contactPreferenceLabelKey,
  formatSriLankaDisplayPhone,
  openPhoneDialer,
  openWhatsAppChat,
} from '@/utils/contactLinks';
import { openGoogleMapsDirections, resolveAreaCoordinates } from '@/utils/locationCoords';
import { formatLkrMinorUnits } from '@/utils/validation';
import { BookingProgressTracker, DIRECT_TRACKER_STAGES } from './BookingStageTracker';
import { DirectBookingPayments } from './DirectBookingPayments';
import { ReviewWorkerSheet } from './ReviewWorkerSheet';
import {
  useDirectBookingAction,
  useFocusedBookingQuery,
} from './useDirectBookings';

const eventLabels = {
  request_created: 'directSent',
  accept_request: 'directWorkerAccepted',
  reject_request: 'directRejected',
  cancel_request: 'directCancelled',
  submit_quotation: 'directQuoteSent',
  accept_quotation: 'directQuoteAccepted',
  decline_quotation: 'directQuoteDeclined',
  start_work: 'directInProgress',
  finish_work: 'directAwaitingConfirmation',
  confirm_work: 'directAwaitingBalance',
  simulated_deposit_succeeded: 'directDepositPaid',
  simulated_balance_succeeded: 'directBalancePaid',
} satisfies Record<
  DirectBookingSnapshot['events'][number]['action'],
  TranslationKey
>;

const trackerStage: Partial<Record<DirectBookingStatus, number>> = {
  confirmed: 1,
  in_progress: 3,
  awaiting_customer_confirmation: 4,
  awaiting_balance: 4,
  completed: 4,
};

const ARRIVED_MARKER_PREFIX = '📍 ';

function formatElapsedClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function DirectBookingDetails({
  id,
  initialPayment,
}: {
  id: string;
  initialPayment?: SimulatedPaymentStage;
}) {
  const { sessionId } = useAuth();
  return (
    <ScopedDetails
      key={`${sessionId}:${id}:${initialPayment ?? ''}`}
      id={id}
      initialPayment={initialPayment}
    />
  );
}

function ScopedDetails({
  id,
  initialPayment,
}: {
  id: string;
  initialPayment?: SimulatedPaymentStage;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();
  const { client, profile } = useAuth();

  const read = useCallback(async () => {
    const [snapshot, page] = await Promise.all([
      getDirectBooking(client, id),
      listBookingMessages(client, id).catch(() => ({ messages: [], hasMore: false })),
    ]);
    if (!snapshot) return null;
    const arrivedMarked = page.messages.some(
      (m) =>
        m.sender_role === 'worker' &&
        typeof m.body === 'string' &&
        (m.body.startsWith(ARRIVED_MARKER_PREFIX) ||
          m.body.toLowerCase().includes('arrived at the job location'))
    );
    return { ...snapshot, arrivedMarked };
  }, [client, id]);

  const {
    data,
    failed,
    unavailable,
    loading,
    refreshing,
    refresh,
  } = useFocusedBookingQuery(read);

  const { run, pending, feedback } = useDirectBookingAction(id, refresh);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [confirm, setConfirm] = useState<'reject_request' | 'cancel_request' | null>(null);
  const [reason, setReason] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [localReview, setLocalReview] = useState<{ rating: number; comment: string | null } | null>(
    null
  );
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setKeyboardHeight(event.endCoordinates.height)
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const worker = profile?.role === 'worker';
  const job = data?.job;
  const discussing = job?.status === 'discussing';
  const awaitingDeposit = job?.status === 'awaiting_deposit';
  const awaitingWorker = discussing && !job?.worker_accepted_at;
  const canSendQuote = Boolean(
    worker && job?.worker_accepted_at && (discussing || awaitingDeposit)
  );
  const latestQuote = data?.quotations?.[0];
  const validQuote = latestQuote?.decision === 'declined' ? undefined : latestQuote;
  const isInProgress = job?.status === 'in_progress';

  const startEvent = useMemo(
    () => data?.events.find((e) => e.action === 'start_work'),
    [data?.events]
  );

  const startedAtMs = useMemo(() => {
    const iso = startEvent?.created_at ?? job?.arrived_at ?? job?.updated_at;
    if (!iso) return null;
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) ? parsed : null;
  }, [job?.arrived_at, job?.updated_at, startEvent?.created_at]);

  useEffect(() => {
    if (!isInProgress) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isInProgress]);

  const elapsedMs = startedAtMs ? Math.max(0, nowMs - startedAtMs) : 0;

  const timerLabels = useMemo(() => {
    if (language === 'si') {
      return { liveTimer: 'සජීවී කාලය', trackTime: 'කාලය බලන්න', directions: 'මාර්ගය' };
    }
    if (language === 'ta') {
      return { liveTimer: 'நேரடி நேரம்', trackTime: 'நேரத்தைப் பார்', directions: 'வழி' };
    }
    return { liveTimer: 'Live Timer', trackTime: 'Track Time', directions: 'Directions' };
  }, [language]);

  const displayTime = (value: string) =>
    new Date(value).toLocaleString(`${language}-LK`, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Colombo',
    });

  function actionButton(
    action: DirectBookingAction,
    label: TranslationKey,
    payload?: BookingPayload,
    secondary = false,
    onSuccess?: () => void
  ) {
    return (
      <Button
        label={t(label)}
        variant={secondary ? 'outline' : 'primary'}
        loading={pending === action}
        disabled={Boolean(pending)}
        onPress={async () => {
          Keyboard.dismiss();
          const ok = await run(action, payload);
          if (ok && onSuccess) onSuccess();
        }}
      />
    );
  }

  const cancelledOrRejected = job?.status === 'cancelled' || job?.status === 'rejected';
  const activeWork = job?.status === 'confirmed' || job?.status === 'in_progress';
  const [statusBg, statusFg] = activeWork
    ? [Colors.successBg, Colors.success]
    : cancelledOrRejected
      ? [Colors.dangerBg, Colors.danger]
      : job?.status === 'completed'
        ? [Colors.surfaceMuted, Colors.textSecondary]
        : [Colors.surfaceTint, Colors.primary];

  const partyName = worker
    ? data?.customer_profile?.full_name || t('directCustomer')
    : data?.worker_profile?.full_name || job?.request_worker_name || '';
  const partyAvatar = worker
    ? data?.customer_profile?.avatar_url
    : data?.worker_profile?.avatar_url;

  const showTracker = Boolean(job && !cancelledOrRejected && job.status !== 'disputed');

  const needsCustomerRating = Boolean(
    !worker &&
      job &&
      (job.status === 'completed' || job.status === 'awaiting_balance') &&
      !(data?.review || localReview)
  );

  const hasStickyFooter = Boolean(
    job &&
      ((worker && awaitingWorker) ||
        canSendQuote ||
        (worker && job.status === 'confirmed') ||
        (worker && job.status === 'in_progress') ||
        job.status === 'awaiting_customer_confirmation' ||
        (!worker && (discussing || awaitingDeposit)) ||
        (!worker && cancelledOrRejected) ||
        needsCustomerRating)
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('directRequestDetails')}
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace(worker ? '/(worker)/jobs' : '/(tabs)/bookings');
          }
        }}
      />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh(true)} />
          }
          contentContainerStyle={[
            styles.content,
            {
              paddingBottom:
                (hasStickyFooter ? Spacing.md : insets.bottom + Spacing.xl) + keyboardHeight,
            },
          ]}>
          {loading ? <ConstructionLoader message={t('loadingText')} /> : null}

          {failed ? (
            <>
              <StatusBanner
                message={t(unavailable ? 'directBackendUnavailable' : 'directReadFailed')}
              />
              <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
            </>
          ) : null}

          {data === null ? <StatusBanner message={t('directUnavailable')} tone="info" /> : null}

          {job ? (
            <>
              {/* 1. COMPACT HERO SUMMARY */}
              <View style={styles.heroCard}>
                <View style={styles.heroTopLine}>
                  <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                    <Text style={[styles.statusBadgeText, { color: statusFg }]}>
                      {t(bookingStatusLabel[job.status])}
                    </Text>
                  </View>
                  <Text style={styles.refId}>#{job.id.slice(0, 6).toUpperCase()}</Text>
                </View>

                <Text style={styles.heroTitle}>{job.title}</Text>

                {discussing ? (
                  <Text style={styles.discussingHint}>
                    {t(awaitingWorker ? 'directWorkerPending' : 'directWorkerAccepted')}
                  </Text>
                ) : null}

                <View style={styles.chipsRow}>
                  <View style={styles.metaChip}>
                    <MapPin size={12} color={Colors.primary} />
                    <Text style={styles.metaChipText}>{job.area}</Text>
                  </View>
                  {job.scheduled_for ? (
                    <View style={styles.metaChip}>
                      <CalendarClock size={12} color={Colors.primary} />
                      <Text style={styles.metaChipText}>{displayTime(job.scheduled_for)}</Text>
                    </View>
                  ) : null}
                  {validQuote ? (
                    <View style={styles.metaChip}>
                      <Text style={[styles.metaChipText, { color: Colors.success }]}>
                        {formatLkrMinorUnits(
                          Math.round(validQuote.total_lkr * 100),
                          `${language}-LK`
                        )}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* LIVE TIMER STRIP WHEN IN PROGRESS */}
                {isInProgress ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/job-timer', params: { bookingId: id } });
                    }}
                    style={({ pressed }) => [
                      styles.liveTimerStrip,
                      pressed && { opacity: 0.88 },
                    ]}>
                    <View style={styles.liveTimerLeft}>
                      <View style={styles.liveDot} />
                      <Text style={styles.liveTimerDigits}>
                        {formatElapsedClock(elapsedMs)}
                      </Text>
                    </View>
                    <View style={styles.liveTimerRight}>
                      <Text style={styles.liveTimerCta}>{timerLabels.trackTime}</Text>
                      <ChevronRight size={15} color={Colors.primary} />
                    </View>
                  </Pressable>
                ) : null}
              </View>

              {/* ACTION FEEDBACK */}
              {feedback ? (
                <View accessibilityLiveRegion="polite">
                  <StatusBanner
                    message={t(feedback.message)}
                    tone={feedback.error ? 'error' : 'success'}
                  />
                </View>
              ) : null}

              {awaitingDeposit && !data.payment ? (
                <StatusBanner message={t('directSimulatedPaymentsUnavailable')} tone="info" />
              ) : null}

              {/* 2. PROGRESS TRACKER (also serves as party card + quick chat) */}
              {showTracker ? (
                <BookingProgressTracker
                  workerName={partyName}
                  workerAvatar={partyAvatar}
                  verified={!worker && Boolean(data.worker_profile?.is_verified)}
                  stages={DIRECT_TRACKER_STAGES}
                  stageIndex={
                    job.status === 'confirmed' && data.arrivedMarked
                      ? 2
                      : (trackerStage[job.status] ?? 0)
                  }
                  stageTitleKey={
                    awaitingWorker
                      ? 'directWorkerPending'
                      : job.status === 'confirmed' && data.arrivedMarked
                        ? 'trackerArrived'
                        : bookingStatusLabel[job.status]
                  }
                  onPressCard={
                    !worker && job.worker_id
                      ? () => router.push({ pathname: '/worker/[id]', params: { id: job.worker_id! } })
                      : undefined
                  }
                  onPressChat={() =>
                    router.push({ pathname: '/chat/[id]', params: { id, direct: '1' } })
                  }
                />
              ) : (
                /* Fallback party card when tracker is hidden (cancelled/rejected/disputed) */
                <Pressable
                  disabled={worker || !job.worker_id}
                  onPress={() => {
                    if (!worker && job.worker_id) {
                      hapticLight();
                      router.push({ pathname: '/worker/[id]', params: { id: job.worker_id } });
                    }
                  }}
                  style={({ pressed }) => [
                    styles.partyCard,
                    pressed && !worker && { opacity: 0.85 },
                  ]}>
                  <View style={styles.partyAvatar}>
                    {partyAvatar ? (
                      <Image
                        source={{ uri: partyAvatar }}
                        style={styles.partyAvatarImg}
                        contentFit="cover"
                      />
                    ) : (
                      <UserIcon size={22} color={Colors.primary} />
                    )}
                  </View>
                  <View style={styles.partyMeta}>
                    <View style={styles.partyNameRow}>
                      <Text numberOfLines={1} style={styles.partyName}>
                        {partyName}
                      </Text>
                      {!worker && data.worker_profile?.is_verified ? (
                        <BadgeCheck size={15} color={Colors.primaryBright} />
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={styles.secondary}>
                      {worker
                        ? t('customerVerifiedAccount')
                        : data.worker_profile?.category_name || t('workerVerifiedBadge')}
                    </Text>
                  </View>
                  {!worker && job.worker_id ? (
                    <View style={styles.profilePill}>
                      <Text style={styles.profilePillText}>{t('profileShort')}</Text>
                      <ChevronRight size={13} color={Colors.primary} />
                    </View>
                  ) : null}
                </Pressable>
              )}

              {/* DECLINED / CANCELLED REASON HIGHLIGHT */}
              {cancelledOrRejected && job.rejection_reason ? (
                <View style={styles.declinedCard}>
                  <View style={styles.declinedTop}>
                    <View style={styles.declinedIconCircle}>
                      <XCircle size={18} color={Colors.danger} />
                    </View>
                    <View style={styles.declinedTitleCopy}>
                      <Text style={styles.declinedEyebrow}>{t(bookingStatusLabel[job.status])}</Text>
                      <Text style={styles.declinedHeading}>{t('declinedReasonHeading')}</Text>
                    </View>
                  </View>
                  <View style={styles.declinedQuoteBox}>
                    <Text style={styles.declinedQuoteText}>{job.rejection_reason}</Text>
                  </View>
                </View>
              ) : null}

              {/* 3. PAYMENTS (when applicable) */}
              {data.payment ? (
                <DirectBookingPayments
                  id={id}
                  status={job.status}
                  payment={data.payment}
                  canPay={profile?.role === 'customer' && profile.id === job.customer_id}
                  initialStage={initialPayment}
                  refreshBooking={refresh}
                />
              ) : null}

              {/* CUSTOMER WORKER REVIEW CARD */}
              {!worker && (data.review || localReview) ? (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderInline}>
                    <Text style={styles.sectionEyebrow}>{t('rateWorkerTitle')}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
                      <View style={styles.ratedChip}>
                        <Star size={12} color={Colors.amber} fill={Colors.amber} />
                        <Text style={styles.ratedChipText}>
                          {(data.review ?? localReview)!.rating}.0
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          hapticLight();
                          setReviewOpen(true);
                        }}
                        hitSlop={8}
                        style={styles.ratedChip}>
                        <Text style={styles.ratedChipText}>{t('editGigBtn')}</Text>
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.body}>
                    {(data.review ?? localReview)!.comment || t('reviewSubmittedToast')}
                  </Text>
                </View>
              ) : null}

              {/* 4. QUICK CONTACT STRIP (Worker View) */}
              {worker ? (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderInline}>
                    <Text style={styles.sectionEyebrow}>{t('preferredContactTitle')}</Text>
                    <View style={styles.contactMethodPill}>
                      {(data.customer_profile?.contact_preference ?? job.contact_preference) ===
                      'phone' ? (
                        <Phone size={12} color={Colors.primary} />
                      ) : (data.customer_profile?.contact_preference ?? job.contact_preference) ===
                        'whatsapp' ? (
                        <MessageCircle size={12} color={Colors.success} />
                      ) : (
                        <MessageSquare size={12} color={Colors.primary} />
                      )}
                      <Text style={styles.contactMethodPillText}>
                        {t(
                          contactPreferenceLabelKey(
                            data.customer_profile?.contact_preference ?? job.contact_preference
                          )
                        )}
                      </Text>
                    </View>
                  </View>

                  {data.customer_profile?.phone ? (
                    <View style={styles.contactBtnsRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          hapticLight();
                          void openPhoneDialer(data.customer_profile?.phone);
                        }}
                        style={({ pressed }) => [
                          styles.callActionBtn,
                          pressed && { opacity: 0.85 },
                        ]}>
                        <Phone size={15} color={Colors.primary} />
                        <Text style={styles.callActionText}>
                          {formatSriLankaDisplayPhone(data.customer_profile.phone)}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          hapticLight();
                          void openWhatsAppChat(
                            data.customer_profile?.phone,
                            `Hi ${partyName}, reaching out regarding your Baas booking (${job.title}).`
                          );
                        }}
                        style={({ pressed }) => [
                          styles.whatsappActionBtn,
                          pressed && { opacity: 0.85 },
                        ]}>
                        <MessageCircle size={15} color={Colors.textInverse} />
                        <Text style={styles.whatsappActionText}>{t('whatsappCustomerBtn')}</Text>
                      </Pressable>
                    </View>
                  ) : awaitingWorker ? (
                    <View style={styles.lockHintRow}>
                      <Lock size={13} color={Colors.textSecondary} />
                      <Text style={styles.lockHintText}>{t('contactMethodLockedHint')}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* 5. SERVICE DETAILS & PHOTOS */}
              <View style={styles.sectionCard}>
                <Text style={styles.sectionEyebrow}>{t('serviceDetailsEyebrow')}</Text>
                <Text style={styles.body}>{job.issue_description}</Text>

                {!showTracker ? (
                  <Button
                    label={t('openChat')}
                    variant="outline"
                    leftIcon={<MessageSquare size={16} color={Colors.primary} />}
                    onPress={() =>
                      router.push({
                        pathname: '/chat/[id]',
                        params: { id, direct: '1' },
                      })
                    }
                  />
                ) : null}

                {job.shared_issue_photos.length ? (
                  <IssuePhotos pathKey={job.shared_issue_photos.join('|')} />
                ) : null}
              </View>

              {/* 6. COMPACT LOCATION + DIRECTIONS */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderInline}>
                  <View style={styles.locationHeaderLeft}>
                    <View style={styles.locationPinBadge}>
                      <MapPin size={15} color={Colors.primary} />
                    </View>
                    <View style={styles.locationTextWrap}>
                      <Text style={styles.sectionEyebrow}>{t('serviceLocationEyebrow')}</Text>
                      <Text numberOfLines={2} style={styles.locationAreaHeading}>
                        {data.address ? `${job.area} · ${data.address}` : job.area}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      hapticLight();
                      void openGoogleMapsDirections(job.area, data.address);
                    }}
                    style={({ pressed }) => [
                      styles.directionsPill,
                      pressed && { opacity: 0.85 },
                    ]}>
                    <Navigation size={13} color={Colors.textInverse} />
                    <Text style={styles.directionsPillText}>{timerLabels.directions}</Text>
                  </Pressable>
                </View>

                {!data.address && awaitingWorker ? (
                  <View style={styles.lockHintRow}>
                    <Lock size={13} color={Colors.textSecondary} />
                    <Text style={styles.lockHintText}>{t('locationExactLockedHint')}</Text>
                  </View>
                ) : null}

                <HomeMap
                  height={118}
                  address={data.address || job.area}
                  latitude={resolveAreaCoordinates(job.area, data.address).latitude}
                  longitude={resolveAreaCoordinates(job.area, data.address).longitude}
                  onPress={() => {
                    hapticLight();
                    void openGoogleMapsDirections(job.area, data.address);
                  }}
                />
              </View>

              {/* 7. COLLAPSIBLE ACTIVITY HISTORY */}
              <View style={styles.sectionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    setHistoryExpanded((prev) => !prev);
                  }}
                  style={styles.sectionHeaderInline}>
                  <View style={styles.historyHeaderLeft}>
                    <Text style={styles.sectionEyebrow}>{t('directHistory')}</Text>
                    <View style={styles.historyCountPill}>
                      <Text style={styles.historyCountText}>{data.events.length}</Text>
                    </View>
                  </View>
                  {historyExpanded ? (
                    <ChevronUp size={17} color={Colors.textSecondary} />
                  ) : (
                    <ChevronDown size={17} color={Colors.textSecondary} />
                  )}
                </Pressable>

                {historyExpanded ? (
                  <View style={styles.timeline}>
                    {data.events.map((event, idx) => {
                      const last = idx === data.events.length - 1;
                      const isRejectOrCancel =
                        event.action === 'reject_request' ||
                        event.action === 'cancel_request' ||
                        event.action === 'decline_quotation';
                      const isSuccess =
                        event.action === 'accept_request' ||
                        event.action === 'accept_quotation' ||
                        event.action === 'finish_work' ||
                        event.action === 'confirm_work' ||
                        event.action === 'simulated_deposit_succeeded' ||
                        event.action === 'simulated_balance_succeeded';
                      const EventIcon = isRejectOrCancel
                        ? XCircle
                        : event.action === 'submit_quotation'
                          ? FileText
                          : event.action === 'start_work'
                            ? Wrench
                            : event.action.includes('simulated')
                              ? Wallet
                              : event.action === 'finish_work' || event.action === 'confirm_work'
                                ? Flag
                                : event.action === 'request_created'
                                  ? ClipboardCheck
                                  : CheckCircle2;
                      const iconBg = isRejectOrCancel
                        ? Colors.dangerBg
                        : isSuccess
                          ? Colors.successBg
                          : Colors.surfaceTint;
                      const iconColor = isRejectOrCancel
                        ? Colors.danger
                        : isSuccess
                          ? Colors.success
                          : Colors.primaryBright;
                      const actorBg =
                        event.actor_role === 'worker'
                          ? Colors.surfaceTint
                          : event.actor_role === 'customer'
                            ? Colors.secondarySoft
                            : Colors.surfaceMuted;
                      const actorColor =
                        event.actor_role === 'worker'
                          ? Colors.primary
                          : event.actor_role === 'customer'
                            ? Colors.secondary
                            : Colors.textSecondary;

                      return (
                        <View key={event.id} style={styles.timelineItem}>
                          <View style={styles.timelineRail}>
                            <View style={[styles.timelineIconCircle, { backgroundColor: iconBg }]}>
                              <EventIcon size={13} color={iconColor} strokeWidth={2.2} />
                            </View>
                            {!last ? <View style={styles.timelineLine} /> : null}
                          </View>
                          <View style={[styles.timelineCopy, last && { paddingBottom: 0 }]}>
                            <View style={styles.timelineTopRow}>
                              <Text style={styles.timelineTitle}>
                                {t(eventLabels[event.action] ?? 'directActionSaved')}
                              </Text>
                              <View style={[styles.actorBadge, { backgroundColor: actorBg }]}>
                                <Text style={[styles.actorBadgeText, { color: actorColor }]}>
                                  {t(
                                    event.actor_role === 'worker'
                                      ? 'directWorker'
                                      : event.actor_role === 'customer'
                                        ? 'directCustomer'
                                        : 'directSystem'
                                  )}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.secondary}>{displayTime(event.created_at)}</Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>

            </>
          ) : null}
        </ScrollView>

        {/* STICKY BOTTOM ACTION BAR — immediate access without scrolling */}
        {hasStickyFooter && job ? (
          <View
            style={[
              styles.stickyFooter,
              { paddingBottom: Math.max(insets.bottom, Spacing.md) },
            ]}>
            {worker && awaitingWorker ? (
              <View style={styles.stickyRow}>
                <View style={styles.stickyHalf}>
                  <Button
                    label={t('directRejectRequest')}
                    variant="outline"
                    disabled={Boolean(pending)}
                    onPress={() => setConfirm('reject_request')}
                  />
                </View>
                <View style={styles.stickyHalf}>
                  {actionButton('accept_request', 'directAcceptRequest')}
                </View>
              </View>
            ) : null}

            {canSendQuote ? (
              <Button
                label={t(latestQuote ? 'directReviseQuote' : 'directSubmitQuote')}
                leftIcon={<FileText size={16} color={Colors.textInverse} />}
                onPress={() =>
                  router.push({ pathname: '/create-quotation', params: { bookingId: id } })
                }
              />
            ) : null}

            {worker && job.status === 'confirmed' ? (
              <View style={styles.stickyCol}>
                {!data.arrivedMarked ? (
                  <Button
                    label={t('workerArrivedBtn')}
                    variant="outline"
                    loading={pending === 'send_message'}
                    disabled={Boolean(pending)}
                    leftIcon={<MapPinCheck size={16} color={Colors.primary} />}
                    onPress={() => {
                      Keyboard.dismiss();
                      void run('send_message', {
                        content: `${ARRIVED_MARKER_PREFIX}${t('workerArrivedMsg')}`,
                      });
                    }}
                  />
                ) : null}
                {actionButton('start_work', 'directStartWork', undefined, false, () => {
                  router.push({ pathname: '/job-timer', params: { bookingId: id } });
                })}
              </View>
            ) : null}

            {worker && job.status === 'in_progress' ? (
              <View style={styles.stickyRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/job-timer', params: { bookingId: id } });
                  }}
                  style={({ pressed }) => [styles.timerBtn, pressed && { opacity: 0.85 }]}>
                  <Timer size={17} color={Colors.primary} />
                  <Text style={styles.timerBtnText}>{timerLabels.liveTimer}</Text>
                </Pressable>
                <View style={styles.stickyPrimaryFlex}>
                  <Button
                    label={t('markWorkAsDoneBtn')}
                    leftIcon={<CheckCircle2 size={17} color={Colors.textInverse} />}
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/job-completion', params: { bookingId: id } });
                    }}
                  />
                </View>
              </View>
            ) : null}

            {job.status === 'awaiting_customer_confirmation' ? (
              <Button
                label={worker ? t('workerReviewCompletionBtn') : t('markWorkAsDoneBtn')}
                leftIcon={<CheckCircle2 size={17} color={Colors.textInverse} />}
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/job-completion', params: { bookingId: id } });
                }}
              />
            ) : null}

            {!worker && (discussing || awaitingDeposit) ? (
              <View style={styles.stickyRow}>
                <View style={styles.stickyHalf}>
                  <Button
                    label={t('cancelBookingBtn')}
                    variant="outline"
                    disabled={Boolean(pending)}
                    onPress={() => setConfirm('cancel_request')}
                  />
                </View>
                <View style={styles.stickyHalf}>
                  <Button
                    label={t('openChat')}
                    leftIcon={<MessageSquare size={16} color={Colors.textInverse} />}
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/chat/[id]', params: { id, direct: '1' } });
                    }}
                  />
                </View>
              </View>
            ) : null}

            {!worker && cancelledOrRejected ? (
              <Button
                label={t('browseOtherProsBtn')}
                variant="outline"
                onPress={() => router.replace('/(tabs)/explore')}
              />
            ) : null}

            {needsCustomerRating ? (
              <Button
                label={t('tapToRateWorker')}
                leftIcon={<Star size={16} color={Colors.textInverse} />}
                onPress={() => {
                  hapticLight();
                  setReviewOpen(true);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {/* REJECT / CANCEL CONFIRMATION SHEET */}
      <BottomSheetModal
        visible={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        avoidKeyboard>
        <View style={styles.confirmSheet}>
          {confirm === 'reject_request' ? (
            <Input
              label={t('directReasonOptional')}
              value={reason}
              onChangeText={setReason}
              maxLength={1000}
            />
          ) : (
            <Text style={styles.body}>{t('cancelBookingConfirmTitle')}</Text>
          )}
          <Button
            label={t(confirm === 'reject_request' ? 'directRejectRequest' : 'cancelBookingBtn')}
            variant="danger"
            loading={Boolean(confirm && pending === confirm)}
            disabled={Boolean(pending)}
            onPress={async () => {
              if (!confirm) return;
              Keyboard.dismiss();
              if (
                await run(
                  confirm,
                  confirm === 'reject_request' ? { content: reason } : {}
                )
              ) {
                setConfirm(null);
              }
            }}
          />
          <Button
            label={t('back')}
            variant="ghost"
            disabled={Boolean(pending)}
            onPress={() => setConfirm(null)}
          />
        </View>
      </BottomSheetModal>

      {job && !worker ? (
        <ReviewWorkerSheet
          visible={reviewOpen}
          jobId={job.id}
          workerName={data?.worker_profile?.full_name || job.request_worker_name}
          workerAvatar={data?.worker_profile?.avatar_url}
          workerRole={data?.worker_profile?.category_name}
          verified={Boolean(data?.worker_profile?.is_verified)}
          initialRating={(data?.review ?? localReview)?.rating}
          initialComment={(data?.review ?? localReview)?.comment}
          onClose={() => setReviewOpen(false)}
          onSubmitted={(review) => {
            setLocalReview(review);
            void refresh(true);
          }}
        />
      ) : null}
    </View>
  );
}

// ISSUE PHOTOS
function IssuePhotos({ pathKey }: { pathKey: string }) {
  const { t } = useLanguage();
  const { client } = useAuth();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const read = useCallback(
    () => getIssuePhotoUrls(client, pathKey.split('|')),
    [client, pathKey]
  );

  const { data, failed, loading, refresh } = useFocusedBookingQuery(read, 90000);
  const preview = previewIndex === null ? null : data?.[previewIndex];

  return (
    <View style={styles.photosWrap}>
      <Text style={styles.sectionEyebrow}>{t('photosSection')}</Text>

      {loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}

      {failed ? (
        <Button
          label={t('directPhotoRetry')}
          variant="outline"
          onPress={() => void refresh(true)}
        />
      ) : null}

      {data ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.photos}>
          {data.map((uri, index) => (
            <Pressable
              key={pathKey.split('|')[index]}
              accessibilityRole="button"
              accessibilityLabel={`${t('photosSection')} ${index + 1}`}
              onPress={() => setPreviewIndex(index)}>
              <Image
                source={{ uri }}
                style={styles.photo}
                contentFit="cover"
                cachePolicy="none"
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <BottomSheetModal visible={Boolean(preview)} onClose={() => setPreviewIndex(null)}>
        <View style={styles.photoPreview}>
          {preview ? (
            <Image
              source={{ uri: preview }}
              style={styles.previewImage}
              contentFit="contain"
              cachePolicy="none"
            />
          ) : null}
          <Button label={t('close')} variant="outline" onPress={() => setPreviewIndex(null)} />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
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
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  refId: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textMuted,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 19,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  discussingHint: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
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
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
  },
  liveTimerStrip: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.input,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  liveTimerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveTimerDigits: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  liveTimerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  liveTimerCta: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  partyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  partyAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  partyAvatarImg: {
    width: '100%',
    height: '100%',
  },
  partyMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  partyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  partyName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  profilePill: {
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
  profilePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  sectionCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  sectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  body: {
    color: Colors.textPrimary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 21,
  },
  contactMethodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  contactMethodPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  contactBtnsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  callActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  callActionText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  whatsappActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.success,
  },
  whatsappActionText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.textInverse,
  },
  secondary: {
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
  },
  timeline: {
    gap: 0,
    marginTop: Spacing.xs,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    minHeight: 46,
  },
  timelineRail: {
    width: 28,
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  timelineIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  timelineCopy: {
    flex: 1,
    paddingBottom: Spacing.md,
    gap: 3,
  },
  timelineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  timelineTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  actorBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    flexShrink: 0,
  },
  actorBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  historyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  historyCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  historyCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  declinedCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.borderError,
    gap: Spacing.md,
  },
  declinedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  declinedIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declinedTitleCopy: {
    flex: 1,
    gap: 1,
  },
  declinedEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: Colors.danger,
  },
  declinedHeading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  declinedQuoteBox: {
    padding: Spacing.md,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderLeftWidth: 3,
    borderLeftColor: Colors.danger,
  },
  declinedQuoteText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  locationHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  locationPinBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationTextWrap: {
    flex: 1,
    gap: 2,
  },
  locationAreaHeading: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  directionsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
  },
  directionsPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textInverse,
  },
  lockHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  lockHintText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  ratedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  ratedChipText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  photosWrap: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  photos: { gap: Spacing.sm },
  photo: {
    width: 132,
    height: 120,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  photoPreview: { padding: Spacing.lg, gap: Spacing.md },
  previewImage: { width: '100%', aspectRatio: 1.15 },
  stickyFooter: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  stickyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stickyCol: {
    gap: Spacing.sm,
  },
  stickyHalf: {
    flex: 1,
  },
  stickyPrimaryFlex: {
    flex: 1,
  },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  timerBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.primary,
  },
  confirmSheet: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
});
