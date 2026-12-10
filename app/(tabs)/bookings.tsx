import React, { useCallback, useMemo, useState } from 'react';
import { markUnreadNotificationsByFilter } from '@/components/home/NotificationsSheet';
import { DirectBookingList } from '@/components/marketplace/DirectBookingList';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type RelativePathString, useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Flame,
  MapPin,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Star,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { bookingCardStyles } from '@/components/marketplace/bookingCardStyles';
import { BookingStageTracker } from '@/components/marketplace/BookingStageTracker';
import { GigDetailModal } from '@/components/marketplace/GigDetailModal';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import {
  type CustomerJobItem,
  useAppState,
} from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';
import { shareJobInvoicePdf } from '@/utils/pdfGenerator';
import { formatLkr, formatWorkerRating } from '@/utils/validation';

const TIP_OPTIONS = [0, 200, 500, 1000];

export default function BookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { client } = useAuth();
  const { jobs, workers, threads, gigOffers, submitReview, acceptGigOffer, toggleGigActive, deleteGig, refreshMarketplace } =
    useAppState();

  const [segment, setSegment] = useState<'active' | 'gigs' | 'completed'>('active');
  const [showCancelledOnly, setShowCancelledOnly] = useState(false);

  const [reviewJob, setReviewJob] = useState<CustomerJobItem | null>(null);
  const [invoiceJob, setInvoiceJob] = useState<CustomerJobItem | null>(null);
  const [offersGig, setOffersGig] = useState<CustomerJobItem | null>(null);
  const [enlargedGig, setEnlargedGig] = useState<CustomerJobItem | null>(null);
  const [declinedOfferWorkerIds, setDeclinedOfferWorkerIds] = useState<string[]>([]);

  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [downloadedPdfIds, setDownloadedPdfIds] = useState<Record<string, boolean>>({});
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [togglingGigId, setTogglingGigId] = useState<string | null>(null);
  const [gigFeedback, setGigFeedback] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [tipLkr, setTipLkr] = useState(200);

  useFocusEffect(
    useCallback(() => {
      void refreshMarketplace();
      void markUnreadNotificationsByFilter(client, {
        excludeKinds: ['message_received', 'verification_approved', 'verification_rejected'],
      });
    }, [client, refreshMarketplace])
  );

  const visibleJobs = useMemo(() => {
    const filtered = jobs.filter((job) => {
      if (segment === 'gigs') return job.bookingType === 'public_post' && job.status === 'open';
      if (job.id.startsWith('job-demo-')) return false;
      if (segment === 'completed') {
        return showCancelledOnly ? job.status === 'cancelled' : job.status === 'completed';
      }
      return (
        job.bookingType === 'direct' &&
        job.status !== 'completed' &&
        job.status !== 'cancelled'
      );
    });
    if (segment === 'gigs') {
      return [...filtered].sort((a, b) => (b.priorityBoostLkr ?? 0) - (a.priorityBoostLkr ?? 0));
    }
    return filtered;
  }, [jobs, segment, showCancelledOnly]);

  const emptyJobs = (
    <Card surface="secondary" radius="lg" padding="lg" style={styles.emptyCard}>
      <View style={styles.iconBadge}>
        <CalendarCheck size={28} color={Colors.primaryBright} strokeWidth={2} />
      </View>
      <Text style={styles.emptyTitle}>{t('noJobsTitle')}</Text>
      <Text style={styles.emptyBody}>{t('noJobsBody')}</Text>
      <Button
        label={segment === 'gigs' ? t('postAGig') : t('explorePros')}
        onPress={() => router.push(segment === 'gigs' ? '/post-gig' : '/(tabs)')}
        style={styles.ctaBtn}
      />
    </Card>
  );

  const pendingOffersByGigId = useMemo(() => {
    const map = new Map<string, number>();
    for (const offer of gigOffers) {
      if (offer.status !== 'pending' || declinedOfferWorkerIds.includes(offer.workerId)) continue;
      map.set(offer.gigId, (map.get(offer.gigId) ?? 0) + 1);
    }
    return map;
  }, [declinedOfferWorkerIds, gigOffers]);

  const totalPendingOffers = useMemo(() => {
    let total = 0;
    for (const job of jobs) {
      if (job.bookingType === 'public_post' && job.status === 'open') {
        total += pendingOffersByGigId.get(job.id) ?? 0;
      }
    }
    return total;
  }, [jobs, pendingOffersByGigId]);

  const matchingOffers = useMemo(() => {
    if (!offersGig) return [];
    return gigOffers
      .filter(
        (o) =>
          o.gigId === offersGig.id &&
          o.status === 'pending' &&
          !declinedOfferWorkerIds.includes(o.workerId)
      )
      .map((o) => {
        const dirWorker = workers.find((w) => w.id === o.workerId);
        const synthesized =
          dirWorker ??
          ({
            id: o.workerId,
            full_name: o.workerName,
            avatar_url: o.workerAvatar,
            hourly_rate_lkr: o.quotedLkr,
            rating: o.workerRating,
            is_verified: true,
            is_available: true,
            location_area: 'Colombo',
            bio: o.note || o.workerCategory,
            completed_jobs: 0,
            category_id: offersGig.categoryId,
            category: { id: offersGig.categoryId, name: o.workerCategory, slug: o.workerCategory.toLowerCase(), is_active: true, base_hourly_rate_lkr: o.quotedLkr, sort_order: 1, supports_half_hour: true, icon_name: 'wrench', created_at: o.createdAt },
          } as (typeof workers)[number]);
        return {
          worker: synthesized,
          quotedLkr: o.quotedLkr,
          etaLabel: o.etaLabel,
          note: o.note,
        };
      });
  }, [declinedOfferWorkerIds, gigOffers, offersGig, workers]);

  const openChatForJob = (job: CustomerJobItem) => {
    hapticLight();
    const match = threads.find((tr) => tr.jobId === job.id || tr.workerId === job.workerId);
    if (match) {
      router.push({ pathname: '/chat/[id]', params: { id: match.id } });
    } else {
      router.push('/(tabs)/chats');
    }
  };

  const openJobDetail = (job: CustomerJobItem) => {
    hapticLight();
    router.push({ pathname: '/booking-detail' as RelativePathString, params: { jobId: job.id } });
  };

  const handleToggleGig = (job: CustomerJobItem) => {
    if (togglingGigId) return;
    const wasPaused = Boolean(job.isGigPaused);
    hapticLight();
    setTogglingGigId(job.id);
    setGigFeedback(null);
    setTimeout(() => {
      toggleGigActive(job.id);
      setTogglingGigId(null);
      hapticSuccess();
      setGigFeedback(wasPaused ? t('successfullyReactivated') : t('successfullyDeactivated'));
    }, 450);
  };

  const handleDeleteGig = (job: CustomerJobItem) => {
    hapticLight();
    const performDelete = () => {
      deleteGig(job.id);
      hapticSuccess();
      setGigFeedback('Gig deleted.');
    };
    if (Platform.OS === 'web') {
      performDelete();
      return;
    }
    Alert.alert(
      'Delete Gig?',
      `Are you sure you want to permanently delete "${job.title}"?`,
      [
        { text: t('cancel'), style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: performDelete },
      ]
    );
  };

  const handleSaveReview = () => {
    if (!reviewJob) return;
    hapticSuccess();
    submitReview(reviewJob.id, rating, comment.trim(), tipLkr);
    setReviewJob(null);
    setComment('');
    setRating(5);
    setTipLkr(200);
  };

  const handleCloseReviewModal = () => {
    hapticLight();
    setReviewJob(null);
  };

  const handleDownloadInvoice = async (job: CustomerJobItem) => {
    hapticLight();
    setPdfError(null);
    setDownloadingPdfId(job.id);
    try {
      const linkedThread = threads.find((tr) => tr.jobId === job.id);
      const approvalItems = linkedThread?.messages
        .slice()
        .reverse()
        .find((m) => m.type === 'approval_card' && m.approval)?.approval?.items;
      const result = await shareJobInvoicePdf(job, approvalItems);
      if (result.error) {
        setPdfError(result.error);
      } else {
        setDownloadedPdfIds((prev) => ({ ...prev, [job.id]: true }));
        hapticSuccess();
      }
    } finally {
      setDownloadingPdfId(null);
    }
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 108 },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.heading}>{t('bookingsGigsTitle')}</Text>
            <Text style={styles.subheading}>{t('myJobsSubtitle')}</Text>
          </View>
          <Pressable
            onPress={() => {
              hapticLight();
              router.push('/post-gig');
            }}
            style={styles.plusBtn}
            hitSlop={8}
            accessibilityLabel={t('postAGig')}>
            <Plus size={20} color={Colors.textPrimary} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={styles.segmentWrap}>
          <SegmentedControl
            value={segment}
            onChange={(next) => {
              setSegment(next);
              setGigFeedback(null);
              if (next !== 'completed') {
                setShowCancelledOnly(false);
              }
            }}
            options={[
              { key: 'active', label: t('activeTab') },
              { key: 'gigs', label: t('gigsTab'), badge: totalPendingOffers },
              { key: 'completed', label: t('completedTab') },
            ]}
          />
        </View>

        {segment !== 'active' ? (
          <View style={styles.sectionSummaryBar}>
            {segment === 'gigs' ? (
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.sectionSummaryText}>
                {t('youGotGigsSummary').replace('{count}', String(visibleJobs.length))}
              </Text>
            ) : null}

            {segment === 'completed' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: showCancelledOnly }}
                onPress={() => {
                  hapticSelect();
                  setShowCancelledOnly((v) => !v);
                }}
                style={[
                  styles.cancelledTogglePill,
                  showCancelledOnly && styles.cancelledTogglePillActive,
                ]}>
                <AlertTriangle size={12} color={showCancelledOnly ? Colors.textInverse : Colors.danger} />
                <Text numberOfLines={1} style={[
                  styles.cancelledToggleText,
                  showCancelledOnly && styles.cancelledToggleTextActive,
                ]}>
                  {t(showCancelledOnly ? 'showingCancelledBtn' : 'showCancelledBtn')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {segment !== 'gigs' ? (
          <DirectBookingList
            list={segment === 'active' ? 'active' : showCancelledOnly ? 'cancelled' : 'completed'}
            bookingCards
            emptyState={visibleJobs.length === 0 ? emptyJobs : undefined}
          />
        ) : null}

        {gigFeedback && segment === 'gigs' ? (
          <View style={styles.gigFeedbackBanner}>
            <CheckCircle2 size={16} color={Colors.success} />
            <Text style={styles.gigFeedbackText}>{gigFeedback}</Text>
          </View>
        ) : null}

        {visibleJobs.length === 0 ? (segment === 'gigs' ? emptyJobs : null) : (
          <View style={styles.list}>
            {visibleJobs.map((job) => {
              const isPaid =
                job.paymentStatus === 'paid' || job.paymentStatus === 'cash_deposited';
              const isInProgress = job.status === 'in_progress';
              const isCancelled = job.status === 'cancelled';
              const isPausedGig = Boolean(job.isGigPaused);
              const isPdfDone = Boolean(downloadedPdfIds[job.id]);
              const isToggling = togglingGigId === job.id;

              const badgeBg = isCancelled
                ? Colors.dangerBg
                : isPausedGig
                  ? Colors.warningBg
                  : job.status === 'completed'
                    ? Colors.surfaceMuted
                    : isInProgress || job.status === 'accepted'
                      ? Colors.successBg
                      : Colors.surfaceTint;
              const badgeText = isCancelled
                ? Colors.danger
                : isPausedGig
                  ? Colors.amber
                  : job.status === 'completed'
                    ? Colors.textSecondary
                    : isInProgress || job.status === 'accepted'
                      ? Colors.success
                      : Colors.primaryBright;
              const badgeLabel = isCancelled
                ? job.cancelledBy === 'worker'
                  ? t('cancelledByProBadge')
                  : t('cancelledBadge')
                : isPausedGig
                  ? t('pausedStatus')
                  : job.status === 'open'
                    ? t('openStatus')
                    : job.status === 'completed'
                      ? t('completedStatus')
                      : job.status === 'in_progress'
                        ? t('activeStatus')
                        : t('pendingStatus');

              const isDetailClickable = segment === 'active' || segment === 'completed' || segment === 'gigs';
              const isEmergencyGig = job.priorityBoostLkr >= 1000;
              const isUrgentGig = job.priorityBoostLkr > 0 && job.priorityBoostLkr < 1000;
              const submittedGigOfferCount = gigOffers.filter((o) => o.gigId === job.id).length;

              return (
                <Pressable
                  key={job.id}
                  onPress={() => {
                    if (segment === 'gigs') {
                      hapticLight();
                      setEnlargedGig(job);
                    } else if (isDetailClickable) {
                      openJobDetail(job);
                    }
                  }}
                  style={({ pressed }) => [
                    bookingCardStyles.jobCard,
                    segment === 'gigs' && isEmergencyGig && styles.emergencyGigCard,
                    segment === 'gigs' && isUrgentGig && styles.urgentGigCard,
                    isDetailClickable && pressed && { opacity: 0.94 },
                  ]}>
                  <View style={bookingCardStyles.jobTopLine}>
                    <Text numberOfLines={1} style={bookingCardStyles.jobTitle}>
                      {job.title}
                    </Text>
                    <View style={[bookingCardStyles.statusBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[bookingCardStyles.statusBadgeText, { color: badgeText }]}>
                        {badgeLabel}
                      </Text>
                    </View>
                  </View>

                  {segment === 'gigs' && (isEmergencyGig || isUrgentGig || submittedGigOfferCount > 0) ? (
                    <View style={styles.gigPriorityRow}>
                      {isEmergencyGig ? (
                        <View style={styles.gigEmergencyBadge}>
                          <Zap size={11} color={Colors.danger} fill={Colors.danger} />
                          <Text style={styles.gigEmergencyBadgeText}>
                            {t('priorityEmergency')} · +{formatLkr(job.priorityBoostLkr)}
                          </Text>
                        </View>
                      ) : isUrgentGig ? (
                        <View style={styles.gigUrgentBadge}>
                          <Flame size={11} color={Colors.amber} />
                          <Text style={styles.gigUrgentBadgeText}>
                            {t('priorityUrgent')} · +{formatLkr(job.priorityBoostLkr)}
                          </Text>
                        </View>
                      ) : null}
                      {submittedGigOfferCount > 0 ? (
                        <View style={styles.gigOffersCountBadge}>
                          <Users size={11} color={Colors.primary} />
                          <Text style={styles.gigOffersCountText}>
                            {submittedGigOfferCount} {t('proOffersTitle')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <Text style={bookingCardStyles.jobDesc} numberOfLines={2}>
                    {job.description}
                  </Text>

                  {segment === 'gigs' && job.photoUrls.length > 0 ? (
                    <View style={styles.gigThumbStrip}>
                      {job.photoUrls.slice(0, 3).map((uri, idx) => (
                        <Image
                          key={`${uri}-${idx}`}
                          source={{ uri }}
                          style={styles.gigThumbImg}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                        />
                      ))}
                    </View>
                  ) : null}

                  {isCancelled && job.cancellationReason ? (
                    <View style={styles.cancelNoteBox}>
                      <AlertTriangle size={14} color={Colors.danger} />
                      <Text numberOfLines={2} style={styles.cancelNoteText}>
                        {job.cancellationReason}
                      </Text>
                    </View>
                  ) : null}

                  <View style={bookingCardStyles.metaChipsRow}>
                    <View style={bookingCardStyles.metaChip}>
                      <Tag size={12} color={Colors.textSecondary} />
                      <Text style={bookingCardStyles.metaChipText}>{job.categoryName}</Text>
                    </View>
                    <View style={bookingCardStyles.metaChip}>
                      <MapPin size={12} color={Colors.textSecondary} />
                      <Text numberOfLines={1} style={bookingCardStyles.metaChipText}>
                        {job.address}
                      </Text>
                    </View>
                  </View>

                  <View style={bookingCardStyles.budgetRow}>
                    <View>
                      <Text style={bookingCardStyles.budgetLabel}>
                        {job.budgetLkr ? t('budgetLabelShort') : t('rateLabelShort')}
                      </Text>
                      <Text style={bookingCardStyles.budgetVal}>
                        {job.budgetLkr
                          ? formatLkr(job.budgetLkr + job.priorityBoostLkr)
                          : `${formatLkr(job.hourlyRateLkr)}${t('perHr')}`}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={bookingCardStyles.postedTime}>
                        {job.scheduledDateLabel} • {job.scheduledTimeLabel}
                      </Text>
                      <View style={styles.proInlineRow}>
                        <Text style={bookingCardStyles.proSub}>{job.workerName}</Text>
                        {job.status === 'completed' && job.workerId ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              openChatForJob(job);
                            }}
                            style={styles.inlineChatChip}
                            hitSlop={6}>
                            <MessageSquare size={12} color={Colors.primary} />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  {job.status === 'completed' && job.reviewSubmitted ? (
                    <View style={styles.reviewedBanner}>
                      <View style={styles.reviewedStars}>
                        <Star size={13} color={Colors.amber} fill={Colors.amber} />
                        <Text style={styles.reviewedScore}>
                          {(job.reviewRating ?? 5).toFixed(1)}
                        </Text>
                      </View>
                      <Text numberOfLines={1} style={styles.reviewedComment}>
                        {job.reviewComment || t('ratedCompletedFallback')}
                      </Text>
                      {job.tipLkr && job.tipLkr > 0 ? (
                        <Text style={styles.reviewedTip}>
                          +{formatLkr(job.tipLkr)} {t('tipSuffix')}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  {segment === 'active' ? (
                    <BookingStageTracker
                      job={job}
                      thread={threads.find(
                        (tr) => tr.jobId === job.id || tr.workerId === job.workerId
                      )}
                    />
                  ) : null}

                  {isDetailClickable ? (
                    <View style={bookingCardStyles.viewDetailRow}>
                      <Text style={bookingCardStyles.viewDetailText}>{t('viewFullBookingDetails')}</Text>
                      <ChevronRight size={14} color={Colors.primaryBright} />
                    </View>
                  ) : null}

                  <View style={bookingCardStyles.actionsStack}>
                    {/* Open Gig: Decide Offers, Edit Gig & Deactivate/Reactivate */}
                    {job.status === 'open' && job.bookingType === 'public_post' ? (
                      <View style={styles.gigActionGroup}>
                        {(pendingOffersByGigId.get(job.id) ?? 0) > 0 ? (
                          <Pressable
                            onPress={() => {
                              hapticLight();
                              setOffersGig(job);
                            }}
                            style={styles.offerAlertBanner}>
                            <View style={styles.offerAlertDot} />
                            <Text numberOfLines={1} style={styles.offerAlertText}>
                              {pendingOffersByGigId.get(job.id)}{' '}
                              {(pendingOffersByGigId.get(job.id) ?? 0) === 1
                                ? 'new pro offer received'
                                : 'new pro offers received'}
                            </Text>
                            <ChevronRight size={14} color={Colors.primaryBright} />
                          </Pressable>
                        ) : null}
                        <View style={styles.completedBtns}>
                          <Pressable
                            onPress={() => {
                              hapticLight();
                              setOffersGig(job);
                            }}
                            disabled={isPausedGig}
                            style={[
                              styles.primaryHalfBtn,
                              isPausedGig && { opacity: 0.45 },
                            ]}>
                            <Users size={15} color={Colors.textInverse} />
                            <Text numberOfLines={1} style={styles.primaryHalfBtnText}>
                              {t('decideOffers')}
                            </Text>
                            {(pendingOffersByGigId.get(job.id) ?? 0) > 0 ? (
                              <View style={styles.offerBtnCountBadge}>
                                <Text style={styles.offerBtnCountText}>
                                  {pendingOffersByGigId.get(job.id)}
                                </Text>
                              </View>
                            ) : null}
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              hapticLight();
                              router.push({
                                pathname: '/post-gig',
                                params: { editId: job.id },
                              });
                            }}
                            style={styles.outlineHalfBtn}>
                            <Edit3 size={14} color={Colors.primary} />
                            <Text numberOfLines={1} style={styles.outlineHalfBtnText}>
                              {t('editGigBtn')}
                            </Text>
                          </Pressable>
                        </View>

                        <View style={styles.completedBtns}>
                          <Pressable
                            onPress={() => handleToggleGig(job)}
                            disabled={isToggling}
                            style={[
                              styles.toggleGigBtn,
                              { flex: 1 },
                              isPausedGig && styles.toggleGigBtnReactivate,
                              isToggling && { opacity: 0.7 },
                            ]}>
                            {isToggling ? (
                              <ActivityIndicator
                                size="small"
                                color={isPausedGig ? Colors.success : Colors.danger}
                              />
                            ) : isPausedGig ? (
                              <PlayCircle size={15} color={Colors.success} />
                            ) : (
                              <PauseCircle size={15} color={Colors.danger} />
                            )}
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.toggleGigText,
                                isPausedGig && { color: Colors.success },
                              ]}>
                              {isToggling
                                ? isPausedGig
                                  ? t('reactivatingGig')
                                  : t('deactivatingGig')
                                : isPausedGig
                                  ? t('reactivateGig')
                                  : t('deactivateGig')}
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleDeleteGig(job)}
                            style={styles.deleteGigBtn}>
                            <Trash2 size={14} color={Colors.danger} />
                            <Text numberOfLines={1} style={styles.deleteGigText}>
                              Delete
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}

                    {job.workerId && job.status !== 'completed' && !isCancelled ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          openChatForJob(job);
                        }}
                        style={bookingCardStyles.primaryFullBtn}>
                        <MessageSquare size={15} color={Colors.textInverse} />
                        <Text style={bookingCardStyles.primaryFullBtnText}>{t('openChat')}</Text>
                      </Pressable>
                    ) : null}

                    {job.status !== 'completed' && !isCancelled && !isPaid && job.bookingType === 'direct' ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          hapticLight();
                          router.push({ pathname: '/checkout', params: { jobId: job.id } });
                        }}
                        style={bookingCardStyles.outlineFullBtn}>
                        <CreditCard size={15} color={Colors.primaryBright} />
                        <Text style={bookingCardStyles.outlineFullBtnText}>{t('proceedToCheckout')}</Text>
                      </Pressable>
                    ) : null}

                    {job.status !== 'completed' && !isCancelled && isPaid && job.bookingType === 'direct' ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          hapticLight();
                          setInvoiceJob(job);
                        }}
                        style={bookingCardStyles.outlineFullBtn}>
                        <FileText size={15} color={Colors.primaryBright} />
                        <Text style={bookingCardStyles.outlineFullBtnText}>{t('viewInvoice')}</Text>
                      </Pressable>
                    ) : null}

                    {isCancelled && job.workerId ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          hapticLight();
                          router.push({
                            pathname: '/book-service',
                            params: { workerId: job.workerId! },
                          });
                        }}
                        style={bookingCardStyles.outlineFullBtn}>
                        <RotateCcw size={15} color={Colors.primaryBright} />
                        <Text style={bookingCardStyles.outlineFullBtnText}>{t('rebook')}</Text>
                      </Pressable>
                    ) : null}

                    {job.status === 'completed' ? (
                      <View style={styles.completedBtnsGroup}>
                        <View style={styles.completedBtns}>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              hapticLight();
                              setInvoiceJob(job);
                            }}
                            style={styles.outlineHalfBtn}>
                            <FileText size={14} color={Colors.primary} />
                            <Text numberOfLines={1} style={styles.outlineHalfBtnText}>
                              {t('viewInvoice')}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              void handleDownloadInvoice(job);
                            }}
                            disabled={downloadingPdfId === job.id}
                            style={[
                              styles.pdfHalfBtn,
                              isPdfDone && styles.pdfHalfBtnDone,
                              downloadingPdfId === job.id && { opacity: 0.6 },
                            ]}>
                            {downloadingPdfId === job.id ? (
                              <ActivityIndicator size="small" color={Colors.primary} />
                            ) : isPdfDone ? (
                              <Check size={14} color={Colors.success} strokeWidth={2.5} />
                            ) : (
                              <Download size={14} color={Colors.primary} />
                            )}
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.pdfHalfBtnText,
                                isPdfDone && { color: Colors.success },
                              ]}>
                              {downloadingPdfId === job.id
                                ? t('creatingPdf')
                                : isPdfDone
                                  ? t('doneLabel')
                                  : t('savePdf')}
                            </Text>
                          </Pressable>
                        </View>

                        <View style={styles.completedBtns}>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              hapticLight();
                              if (job.workerId) {
                                router.push({
                                  pathname: '/book-service',
                                  params: { workerId: job.workerId },
                                });
                              } else {
                                router.push({
                                  pathname: '/post-gig',
                                  params: { duplicateId: job.id },
                                });
                              }
                            }}
                            style={styles.outlineHalfBtn}>
                            <RotateCcw size={14} color={Colors.primary} />
                            <Text numberOfLines={1} style={styles.outlineHalfBtnText}>
                              {t('rebook')}
                            </Text>
                          </Pressable>

                          {!job.reviewSubmitted ? (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                hapticLight();
                                setRating(5);
                                setComment('');
                                setTipLkr(200);
                                setReviewJob(job);
                              }}
                              style={styles.primaryHalfBtn}>
                              <Star size={14} color={Colors.textInverse} />
                              <Text numberOfLines={1} style={styles.primaryHalfBtnText}>
                                {t('leaveReview')}
                              </Text>
                            </Pressable>
                          ) : (
                            <View style={styles.ratedHalfBtn}>
                              <CheckCircle2 size={14} color={Colors.success} />
                              <Text numberOfLines={1} style={styles.ratedHalfBtnText}>
                                {t('ratedLabel')} ★ {job.reviewRating ?? 5}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Decide Gig Offers Sheet */}
      <BottomSheetModal
        visible={offersGig !== null}
        onClose={() => setOffersGig(null)}
        sheetStyle={styles.sheetInner}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{t('proOffersTitle')}</Text>
          <Pressable onPress={() => setOffersGig(null)} style={styles.modalClose}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <Text style={styles.offerGigTitle}>{offersGig?.title}</Text>

        {matchingOffers.length === 0 ? (
          <Text style={styles.noOffersText}>{t('noRemainingOffers')}</Text>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.offersList}>
            {matchingOffers.map(({ worker, quotedLkr, etaLabel, note }) => (
              <View key={worker.id} style={styles.offerCard}>
                <View style={styles.offerTop}>
                  {worker.avatar_url ? (
                    <Image
                      source={{ uri: worker.avatar_url }}
                      style={styles.offerAvatar}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  ) : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.offerNameRow}>
                      <Text numberOfLines={1} style={styles.offerName}>{worker.full_name}</Text>
                      {worker.is_verified ? (
                        <BadgeCheck size={14} color={Colors.primaryBright} />
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={styles.offerMeta}>
                      ★ {formatWorkerRating(worker.rating, worker.completed_jobs)} • {etaLabel}
                    </Text>
                  </View>
                  <Text style={styles.offerPrice}>{formatLkr(quotedLkr)}</Text>
                </View>

                {note ? (
                  <Text numberOfLines={2} style={styles.offerNoteText}>
                    {note}
                  </Text>
                ) : null}

                <View style={styles.offerBtns}>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      setDeclinedOfferWorkerIds((prev) => [...prev, worker.id]);
                    }}
                    style={styles.offerDeclineBtn}>
                    <Text style={styles.offerDeclineText}>{t('deny')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      if (!offersGig) return;
                      hapticSuccess();
                      const thread = await acceptGigOffer(offersGig.id, worker, quotedLkr);
                      setOffersGig(null);
                      router.push({ pathname: '/chat/[id]', params: { id: thread.id } });
                    }}
                    style={styles.offerAcceptBtn}>
                    <Text style={styles.offerAcceptText}>{t('acceptAndChat')}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </BottomSheetModal>

      {/* Rate Modal — Shows Worker PFP & closes smoothly without page refresh */}
      <BottomSheetModal
        visible={reviewJob !== null}
        onClose={handleCloseReviewModal}
        avoidKeyboard
        sheetStyle={styles.sheetInner}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{t('leaveReview')}</Text>
          <Pressable onPress={handleCloseReviewModal} style={styles.modalClose}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        {reviewJob ? (
          <View style={styles.reviewWorkerBlock}>
            <View style={styles.reviewAvatarWrap}>
              <Text style={styles.reviewAvatarInitials}>
                {reviewJob.workerName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </Text>
              {reviewJob.workerAvatar ? (
                <Image
                  source={{ uri: reviewJob.workerAvatar }}
                  style={styles.reviewAvatarImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : null}
            </View>
            <View style={styles.reviewNameRow}>
              <Text style={styles.reviewWorkerName}>{reviewJob.workerName}</Text>
              <BadgeCheck size={16} color={Colors.primaryBright} />
            </View>
            <Text style={styles.reviewWorkerRole}>{reviewJob.workerRole}</Text>
          </View>
        ) : null}

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Pressable
              key={star}
              onPress={() => {
                hapticSelect();
                setRating(star);
              }}
              hitSlop={6}>
              <Star
                size={30}
                color={Colors.amber}
                fill={star <= rating ? Colors.amber : 'none'}
              />
            </Pressable>
          ))}
        </View>

        <Input
          label={t('writeReviewLabel')}
          placeholder={t('rateWritePlaceholder')}
          value={comment}
          onChangeText={setComment}
          multiline
          numberOfLines={3}
        />

        <Text style={styles.tipLabel}>{t('addTipOptional')}</Text>
        <View style={styles.tipRow}>
          {TIP_OPTIONS.map((amt) => {
            const active = tipLkr === amt;
            return (
              <Pressable
                key={amt}
                onPress={() => {
                  hapticSelect();
                  setTipLkr(amt);
                }}
                style={[styles.tipChip, active && styles.tipChipActive]}>
                <Text style={[styles.tipChipText, active && styles.tipChipTextActive]}>
                  {amt === 0 ? t('noTip') : formatLkr(amt)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Button label={t('confirm')} onPress={handleSaveReview} />
      </BottomSheetModal>

      {/* Invoice Modal */}
      <BottomSheetModal
        visible={invoiceJob !== null}
        onClose={() => {
          setPdfError(null);
          setInvoiceJob(null);
        }}
        sheetStyle={styles.sheetInner}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{t('invoiceSummary')}</Text>
          <Pressable
            onPress={() => {
              setPdfError(null);
              setInvoiceJob(null);
            }}
            style={styles.modalClose}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        {invoiceJob ? (
          (() => {
            const baseLabor = invoiceJob.hourlyRateLkr * invoiceJob.estimatedHours;
            const subtotal =
              baseLabor + invoiceJob.upfrontMaterialLkr + invoiceJob.priorityBoostLkr;
            const tax = Math.round(subtotal * 0.05);
            const tip = invoiceJob.tipLkr ?? 0;
            const grandTotal = subtotal + tax + tip;
            const settled =
              invoiceJob.paymentStatus === 'paid' || invoiceJob.paymentStatus === 'cash_deposited';
            const modalPdfDone = Boolean(downloadedPdfIds[invoiceJob.id]);
            return (
              <>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  style={styles.invoiceScroll}
                  contentContainerStyle={styles.invoiceScrollContent}>
                  <View style={styles.invoiceBox}>
                    <View style={styles.invRow}>
                      <Text style={styles.invKey}>{t('invoiceIdLabel')}</Text>
                      <Text style={styles.invVal}>INV-{invoiceJob.id.slice(-6).toUpperCase()}</Text>
                    </View>
                    <View style={styles.invRow}>
                      <Text style={styles.invKey}>{t('servicedByLabel')}</Text>
                      <Text style={styles.invValWrap}>{invoiceJob.workerName}</Text>
                    </View>
                    <View style={styles.invRow}>
                      <Text style={styles.invKey}>{t('jobLabel')}</Text>
                      <Text style={styles.invValWrap}>{invoiceJob.title}</Text>
                    </View>
                    {invoiceJob.address ? (
                      <View style={styles.invRow}>
                        <Text style={styles.invKey}>{t('locationLabel')}</Text>
                        <Text style={styles.invValWrap}>{invoiceJob.address}</Text>
                      </View>
                    ) : null}
                    <View style={styles.invDivider} />
                    <View style={styles.invRow}>
                      <Text style={styles.invKey}>
                        {t('baseRateLabel')} ({invoiceJob.estimatedHours} {t('hrsUnit')})
                      </Text>
                      <Text style={styles.invVal}>{formatLkr(baseLabor)}</Text>
                    </View>
                    {invoiceJob.upfrontMaterialLkr > 0 ? (
                      <View style={styles.invRow}>
                        <Text style={styles.invKey}>{t('approvedMaterialsLabel')}</Text>
                        <Text style={styles.invVal}>{formatLkr(invoiceJob.upfrontMaterialLkr)}</Text>
                      </View>
                    ) : null}
                    {invoiceJob.priorityBoostLkr > 0 ? (
                      <View style={styles.invRow}>
                        <Text style={styles.invKey}>{t('priorityBoostLabel')}</Text>
                        <Text style={styles.invVal}>{formatLkr(invoiceJob.priorityBoostLkr)}</Text>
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
                        {settled ? t('totalSettledLabel') : t('totalEstimateLabel')}
                      </Text>
                      <Text style={styles.invTotalVal}>{formatLkr(grandTotal)}</Text>
                    </View>
                  </View>
                </ScrollView>

                {pdfError ? <Text style={styles.pdfErrorText}>{pdfError}</Text> : null}

                <View style={styles.completedBtns}>
                  <Pressable
                    onPress={() => void handleDownloadInvoice(invoiceJob)}
                    disabled={downloadingPdfId === invoiceJob.id}
                    style={[
                      styles.downloadPdfModalBtn,
                      modalPdfDone && styles.downloadPdfModalBtnDone,
                      downloadingPdfId === invoiceJob.id && { opacity: 0.65 },
                    ]}>
                    {downloadingPdfId === invoiceJob.id ? (
                      <ActivityIndicator size="small" color={Colors.primary} />
                    ) : modalPdfDone ? (
                      <Check size={16} color={Colors.success} strokeWidth={2.5} />
                    ) : (
                      <Download size={16} color={Colors.primary} />
                    )}
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.downloadPdfModalText,
                        modalPdfDone && { color: Colors.success },
                      ]}>
                      {downloadingPdfId === invoiceJob.id
                        ? t('creatingPdfFull')
                        : modalPdfDone
                          ? t('doneLabel')
                          : t('downloadPdfBtn')}
                    </Text>
                  </Pressable>
                  <Button
                    label={t('close')}
                    fullWidth={false}
                    style={{ flex: 1 }}
                    onPress={() => {
                      setPdfError(null);
                      setInvoiceJob(null);
                    }}
                  />
                </View>
              </>
            );
          })()
        ) : null}
      </BottomSheetModal>

      <GigDetailModal
        visible={Boolean(enlargedGig)}
        onClose={() => setEnlargedGig(null)}
        workerView={false}
        gig={
          enlargedGig
            ? {
                id: enlargedGig.id,
                title: enlargedGig.title,
                description: enlargedGig.description,
                categorySlug: enlargedGig.categoryName.toLowerCase().replace(/\s+/g, '-'),
                categoryName: enlargedGig.categoryName,
                area: enlargedGig.address,
                address: enlargedGig.address,
                distanceKm: 1.5,
                budgetMinLkr:
                  enlargedGig.budgetLkr ??
                  Math.round(enlargedGig.hourlyRateLkr * Math.max(1, enlargedGig.estimatedHours)),
                budgetMaxLkr:
                  (enlargedGig.budgetLkr ??
                    Math.round(
                      enlargedGig.hourlyRateLkr * Math.max(1, enlargedGig.estimatedHours)
                    )) + enlargedGig.priorityBoostLkr,
                priorityBoostLkr: enlargedGig.priorityBoostLkr,
                timelineLabel: `${enlargedGig.scheduledDateLabel} · ${enlargedGig.scheduledTimeLabel}`,
                urgency:
                  enlargedGig.priorityBoostLkr >= 1000
                    ? 'emergency'
                    : enlargedGig.priorityBoostLkr > 0
                      ? 'urgent'
                      : 'normal',
                contactPreference: enlargedGig.scheduledTimeLabel.toLowerCase().includes('whatsapp')
                  ? 'whatsapp'
                  : enlargedGig.scheduledTimeLabel.toLowerCase().includes('phone')
                    ? 'phone'
                    : 'in_app',
                customerName: t('directCustomer'),
                customerPhone: '+94770000101',
                customerVerified: true,
                customerCompletedJobs: 1,
                postedAgoLabel: enlargedGig.scheduledDateLabel,
                postedAtMs: Date.parse(enlargedGig.createdAt) || Date.now(),
                responsesCount: gigOffers.filter((o) => o.gigId === enlargedGig.id).length,
                photoUrls: enlargedGig.photoUrls,
              }
            : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  plusBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrap: {
    marginBottom: Spacing.md,
  },
  sectionSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  sectionSummaryText: {
    flex: 1,
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  cancelledTogglePill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.dangerBg,
  },
  cancelledTogglePillActive: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  cancelledToggleText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.danger,
  },
  cancelledToggleTextActive: {
    color: Colors.textInverse,
  },
  gigFeedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.input,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    marginBottom: Spacing.md,
  },
  gigFeedbackText: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.success,
  },
  emptyCard: {
    alignItems: 'center',
    padding: Spacing.xxl,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  emptyBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: Spacing.xs,
  },
  ctaBtn: {
    marginTop: Spacing.xl,
  },
  list: {
    gap: Spacing.md,
  },
  cancelNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  cancelNoteText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.danger,
    lineHeight: 17,
  },
  proInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  inlineChatChip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reviewedStars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewedScore: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  reviewedComment: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  reviewedTip: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.success,
  },
  completedBtnsGroup: {
    gap: Spacing.sm,
  },
  completedBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  gigActionGroup: {
    gap: Spacing.sm,
  },
  offerAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  offerAlertDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primaryBright,
  },
  offerAlertText: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  offerBtnCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerBtnCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.primaryBright,
  },
  toggleGigBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.dangerBg,
  },
  toggleGigBtnReactivate: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  toggleGigText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  outlineHalfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  outlineHalfBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  primaryHalfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  primaryHalfBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textInverse,
  },
  ratedHalfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  ratedHalfBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.success,
  },
  deleteGigBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.dangerBg,
  },
  deleteGigText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  pdfHalfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
  },
  pdfHalfBtnDone: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  pdfHalfBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  sheetInner: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerGigTitle: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  noOffersText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
  offersList: {
    gap: Spacing.md,
  },
  offerCard: {
    padding: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  offerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  offerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
  },
  offerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  offerName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  offerMeta: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  offerPrice: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primaryBright,
  },
  offerBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  offerDeclineBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerDeclineText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  offerAcceptBtn: {
    flex: 1.4,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerAcceptText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textInverse,
  },
  reviewWorkerBlock: {
    alignItems: 'center',
    gap: 4,
  },
  reviewAvatarWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 2,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 4,
  },
  reviewAvatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.primary,
  },
  reviewAvatarImg: {
    ...StyleSheet.absoluteFillObject,
  },
  reviewNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  reviewWorkerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  reviewWorkerRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  tipLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  tipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  tipChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  tipChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  tipChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  tipChipTextActive: {
    color: Colors.textInverse,
  },
  invoiceScroll: {
    maxHeight: 340,
  },
  invoiceScrollContent: {
    paddingBottom: Spacing.xs,
  },
  invoiceBox: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  invRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  invKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    flexShrink: 0,
  },
  invVal: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlign: 'right',
    flexShrink: 1,
  },
  invValWrap: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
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
  downloadPdfModalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 52,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  downloadPdfModalBtnDone: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  downloadPdfModalText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  emergencyGigCard: {
    borderColor: Colors.borderError,
    backgroundColor: '#FFFBFB',
  },
  urgentGigCard: {
    borderColor: '#FDE68A',
  },
  gigPriorityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  gigEmergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.dangerBg,
  },
  gigEmergencyBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.danger,
  },
  gigUrgentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  gigUrgentBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.amber,
  },
  gigOffersCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  gigOffersCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  gigThumbStrip: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: 2,
  },
  gigThumbImg: {
    width: 66,
    height: 52,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  offerNoteText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
});
