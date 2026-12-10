import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CalendarClock,
  ChevronRight,
  CircleCheck,
  Flame,
  Images,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Receipt,
  Sparkles,
  Star,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookingNotificationBell, useBookingNotifications } from '@/components/home/NotificationsSheet';
import { BookingProgressTracker, DIRECT_TRACKER_STAGES } from '@/components/marketplace/BookingStageTracker';
import { bookingCardStyles } from '@/components/marketplace/bookingCardStyles';
import { GigDetailModal } from '@/components/marketplace/GigDetailModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { buildWorkerOpenGigs, type OpenCustomerGig, sortAndFilterWorkerGigs } from '@/lib/openGigs';
import { readWorkerDashboard, updateWorkerAvailability } from '@/lib/workerDashboard';
import { contactPreferenceLabelKey } from '@/utils/contactLinks';
import { hapticLight, hapticSelect, hapticWarning } from '@/utils/haptics';
import { effectiveWorkerRating, formatLkr, formatLkrMinorUnits } from '@/utils/validation';
import { useFocusedBookingQuery } from './useDirectBookings';
import { WorkerApplicationContext } from './WorkerRequestsScreen';
import { WorkerVerificationStatusPage } from './WorkerVerificationStatusPage';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function WorkerDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client, profile } = useAuth();
  const { categories, publicGigs, gigOffers } = useAppState();
  const { t, language } = useLanguage();
  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;
  const workerId = worker?.verification === 'approved' ? worker.id : undefined;
  const read = useCallback(
    () => (workerId ? readWorkerDashboard(client, workerId) : Promise.resolve(null)),
    [client, workerId]
  );
  const dashboard = useFocusedBookingQuery(read, 30000);
  const feed = useBookingNotifications();

  const [refreshing, setRefreshing] = useState(false);
  const [optimisticAvailable, setOptimisticAvailable] = useState<boolean | null>(null);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  const [selectedGig, setSelectedGig] = useState<OpenCustomerGig | null>(null);
  const desiredAvailability = useRef<boolean | null>(null);
  const inFlightAvailability = useRef(false);

  const data = dashboard.data;
  const number = (value: number) => value.toLocaleString(`${language}-LK`);
  const money = (value: number) => formatLkrMinorUnits(value, `${language}-LK`);

  useEffect(() => {
    if (!inFlightAvailability.current && data?.available !== undefined && data.available !== null) {
      setOptimisticAvailable(data.available);
    } else if (
      !inFlightAvailability.current &&
      worker?.is_available !== undefined &&
      worker?.is_available !== null &&
      optimisticAvailable === null
    ) {
      setOptimisticAvailable(worker.is_available);
    }
  }, [data?.available, optimisticAvailable, worker?.is_available]);

  const effectiveAvailable = optimisticAvailable ?? data?.available ?? worker?.is_available ?? true;

  const displayName = worker?.full_name || profile?.fullName || t('welcomeBack');
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;
  const userInitial = (displayName.trim()[0] ?? 'B').toUpperCase();
  const primaryArea = worker?.location_area || worker?.work_places?.[0] || 'Colombo';
  const distinctPlaces = Array.from(
    new Set((worker?.work_places ?? []).map((p) => p.trim()).filter(Boolean))
  );
  const additionalCitiesCount = Math.max(
    0,
    distinctPlaces.filter((p) => p.toLowerCase() !== primaryArea.toLowerCase()).length
  );
  const portfolioThumbs = (worker?.portfolio_items?.length
    ? worker.portfolio_items.map((item) => item.url)
    : worker?.portfolio_urls ?? []
  ).filter(Boolean);

  const workerCategorySlugs = useMemo(() => {
    const ids = new Set(worker?.category_ids ?? []);
    return categories.filter((c) => ids.has(c.id)).map((c) => c.slug);
  }, [categories, worker?.category_ids]);

  const workerPrimaryCategoryName = useMemo(() => {
    const firstId = worker?.category_ids?.[0];
    return categories.find((c) => c.id === firstId)?.name ?? 'Specialist';
  }, [categories, worker?.category_ids]);

  const openGigsPreview = useMemo(() => {
    const all = buildWorkerOpenGigs(publicGigs, worker?.location_area ?? profile?.homeAddress);
    return sortAndFilterWorkerGigs(all, {
      myTradeSlugs: workerCategorySlugs,
      sortBy: 'priority',
    }).slice(0, 3);
  }, [profile?.homeAddress, publicGigs, worker?.location_area, workerCategorySlugs]);

  const workerOfferByGigId = useMemo(() => {
    const map = new Map<string, number>();
    const wId = workerId ?? 'worker-local';
    for (const offer of gigOffers) {
      if (offer.workerId === wId) map.set(offer.gigId, offer.quotedLkr);
    }
    return map;
  }, [gigOffers, workerId]);

  async function refresh() {
    hapticLight();
    setRefreshing(true);
    try {
      await Promise.all([application?.refresh(), dashboard.refresh(true), feed.refresh()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function flushAvailabilityQueue() {
    if (inFlightAvailability.current) return;
    inFlightAvailability.current = true;
    try {
      while (desiredAvailability.current !== null) {
        const nextValue = desiredAvailability.current;
        desiredAvailability.current = null;
        await updateWorkerAvailability(client, nextValue);
      }
      setAvailabilityFailed(false);
    } catch {
      hapticWarning();
      setAvailabilityFailed(true);
      setOptimisticAvailable(data?.available ?? worker?.is_available ?? null);
    } finally {
      inFlightAvailability.current = false;
    }
  }

  function toggleAvailability(nextValue: boolean) {
    if (!workerId) return;
    hapticSelect();
    setAvailabilityFailed(false);
    setOptimisticAvailable(nextValue);
    desiredAvailability.current = nextValue;
    void flushAvailabilityQueue();
  }

  if (worker && (worker.verification === 'pending' || worker.verification === 'rejected')) {
    return (
      <WorkerVerificationStatusPage
        worker={worker}
        onRefresh={async () => {
          await application?.refresh();
        }}
      />
    );
  }

  const upcomingScheduleDate = data?.upcoming?.schedule ? new Date(data.upcoming.schedule) : null;
  const upcomingFormatted = upcomingScheduleDate
    ? upcomingScheduleDate.toLocaleString(`${language}-LK`, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Colombo',
      })
    : null;

  // Show only the single highest-priority spotlight to keep Home uncluttered
  const prioritySpotlight = data?.nextFinishable
    ? {
        kind: 'finishable' as const,
        job: data.nextFinishable,
        badge: t('workerFinishSpotlightBadge'),
        cta: t('markWorkAsDoneBtn'),
        tone: Colors.success,
        bg: Colors.successBg,
        border: Colors.successBorder,
        onPress: () =>
          router.push({ pathname: '/job-completion', params: { bookingId: data.nextFinishable!.id } }),
      }
    : data?.awaitingConfirmation
      ? {
          kind: 'awaiting' as const,
          job: data.awaitingConfirmation,
          badge: t('workerAwaitingConfirmSpotlightBadge'),
          cta: t('workerReviewCompletionBtn'),
          tone: Colors.amber,
          bg: Colors.warningBg,
          border: '#FDE68A',
          onPress: () =>
            router.push({
              pathname: '/job-completion',
              params: { bookingId: data.awaitingConfirmation!.id },
            }),
        }
      : data?.nextIncoming
        ? {
            kind: 'incoming' as const,
            job: data.nextIncoming,
            badge: t('workerNewRequestSpotlight'),
            cta: t('workerReviewQuoteBtn'),
            tone: Colors.primary,
            bg: Colors.surfaceTint,
            border: Colors.accentBorder,
            onPress: () =>
              router.push({
                pathname: '/booking-detail',
                params: { requestId: data.nextIncoming!.id },
              }),
          }
        : null;

  return (
    <>
      <ScrollView
        style={styles.screen}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.sm, paddingBottom: insets.bottom + 108 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={Colors.primaryBright}
            onRefresh={() => void refresh()}
          />
        }>
        {/* 1. Top Bar (Matches Customer Home clean header — only primary city + additional cities) */}
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              hapticLight();
              router.push('/(worker)/worker-profile');
            }}
            style={styles.locationBlock}>
            <View style={styles.locationPinCircle}>
              <MapPin size={18} color={Colors.textInverse} strokeWidth={2.2} />
            </View>
            <View style={styles.locationTextWrap}>
              <View style={styles.verifiedEyebrowRow}>
                <BadgeCheck size={12} color={Colors.primaryBright} strokeWidth={2.4} />
                <Text numberOfLines={1} style={styles.verifiedEyebrow}>
                  {t('workerVerifiedBadge')}
                </Text>
              </View>
              <Text numberOfLines={1} style={styles.locationAreaTitle}>
                {primaryArea}
              </Text>
              {additionalCitiesCount > 0 ? (
                <Text numberOfLines={1} style={styles.locationStreetSub}>
                  +{additionalCitiesCount} {t('workerAdditionalCitiesLabel').toLowerCase()}
                </Text>
              ) : null}
            </View>
          </Pressable>

          <View style={styles.headerActions}>
            <BookingNotificationBell feed={feed} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tabProfile')}
              onPress={() => {
                hapticLight();
                router.push('/(worker)/worker-profile');
              }}
              style={styles.profileChipBtn}>
              {profile?.avatarUrl ? (
                <Image
                  source={{ uri: profile.avatarUrl }}
                  style={styles.profileChipImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <Text style={styles.profileChipText}>{userInitial}</Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* 2. Crisp Greeting Header */}
        <View style={styles.heroBlock}>
          <Text numberOfLines={1} style={styles.heroSub}>
            {t('welcomeBack')}, {firstName}
          </Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>
            {t('workerDashboardTitle')}
          </Text>
        </View>

        {application?.loading || (workerId && dashboard.loading && !data) ? (
          <ConstructionLoader size="sm" message={t('loadingText')} />
        ) : null}
        {application?.failed ? (
          <Card style={styles.stack}>
            <StatusBanner
              message={t(
                application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed'
              )}
            />
            <Button
              label={t('retry')}
              variant="outline"
              onPress={() => void refresh()}
              loading={refreshing}
            />
          </Card>
        ) : null}
        {application?.data !== undefined && !workerId ? (
          <Card style={styles.stack}>
            <StatusBanner message={t('workerRecordUnavailable')} tone="info" />
            <Button
              label={t('tabProfile')}
              variant="outline"
              onPress={() => router.push('/(worker)/worker-profile')}
            />
          </Card>
        ) : null}
        {workerId && dashboard.failed && !data ? (
          <Card style={styles.stack}>
            <StatusBanner
              message={t(dashboard.unavailable ? 'directBackendUnavailable' : 'directReadFailed')}
            />
            <Button
              label={t('retry')}
              variant="outline"
              loading={dashboard.refreshing}
              onPress={() => void dashboard.refresh(true)}
            />
          </Card>
        ) : null}

        {workerId ? (
          <>
            {/* 3a. Clean White-Surface Online Availability Bar (no loud green box) */}
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: effectiveAvailable }}
              accessibilityLabel={t('workerAvailableForWork')}
              onPress={() => toggleAvailability(!effectiveAvailable)}
              style={styles.availabilityRow}>
              <View style={styles.availabilityLeft}>
                <View
                  style={[
                    styles.statusDotRing,
                    {
                      backgroundColor: effectiveAvailable
                        ? 'rgba(5, 150, 105, 0.14)'
                        : Colors.surfaceMuted,
                    },
                  ]}>
                  <View
                    style={[
                      styles.statusDotCore,
                      { backgroundColor: effectiveAvailable ? Colors.success : Colors.textMuted },
                    ]}
                  />
                </View>
                <View style={styles.availabilityCopy}>
                  <Text style={styles.availabilityTitle}>
                    {t(effectiveAvailable ? 'workerAcceptingJobsPill' : 'workerOfflinePill')}
                  </Text>
                  <Text numberOfLines={1} style={styles.availabilitySub}>
                    {t(effectiveAvailable ? 'workerOnlineSub' : 'workerOfflineSub')}
                  </Text>
                </View>
              </View>
              <Switch
                accessibilityLabel={t('workerAvailableForWork')}
                trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                thumbColor={Colors.background}
                value={effectiveAvailable}
                onValueChange={(value) => toggleAvailability(value)}
              />
            </Pressable>

            {availabilityFailed ? (
              <StatusBanner message={t('workerAvailabilityFailed')} tone="error" />
            ) : null}

            {/* 3b. Cobalt Hero Banner (Mirrors Customer Home's postGigBanner with cleanly clipped orbs) */}
            <View style={styles.heroBanner}>
              <View pointerEvents="none" style={styles.heroOrbTopRight} />
              <View pointerEvents="none" style={styles.heroOrbBottomRight} />

              <View style={styles.heroBannerTop}>
                <View style={styles.heroBannerCopy}>
                  <View style={styles.heroEyebrowRow}>
                    <Wallet size={13} color="rgba(255,255,255,0.85)" />
                    <Text style={styles.heroEyebrowText}>{t('workerTodayEarnings')}</Text>
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.heroEarningsAmount}>
                    {data?.earnings === null || data?.earnings === undefined
                      ? formatLkr(0)
                      : money(data.earnings)}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/(worker)/jobs', params: { tab: 'incoming' } });
                  }}
                  style={({ pressed }) => [styles.heroRequestsPill, pressed && { opacity: 0.92 }]}>
                  <Text style={styles.heroRequestsText}>
                    {number(data?.incoming ?? 0)} {t('workerPendingRequestsShort')}
                  </Text>
                  <ArrowRight size={13} color={Colors.primary} strokeWidth={2.5} />
                </Pressable>
              </View>

              <View style={styles.heroFooterRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push('/(worker)/worker-earnings');
                  }}
                  style={styles.heroFooterLink}>
                  <Text style={styles.heroFooterLinkText}>{t('earningsTitle')}</Text>
                  <ChevronRight size={14} color="rgba(255,255,255,0.9)" />
                </Pressable>
                <View style={styles.heroSimPill}>
                  <Text style={styles.heroSimText}>{t('directPaymentSimulated')}</Text>
                </View>
              </View>
            </View>

            {/* 4. Single Contextual Priority Spotlight */}
            {prioritySpotlight ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  hapticLight();
                  prioritySpotlight.onPress();
                }}
                style={({ pressed }) => [
                  styles.spotlightCard,
                  { backgroundColor: prioritySpotlight.bg, borderColor: prioritySpotlight.border },
                  pressed && { opacity: 0.92 },
                ]}>
                <View style={styles.spotlightTop}>
                  <View style={[styles.spotlightBadge, { borderColor: prioritySpotlight.border }]}>
                    <View style={[styles.spotlightDot, { backgroundColor: prioritySpotlight.tone }]} />
                    <Text style={[styles.spotlightBadgeText, { color: prioritySpotlight.tone }]}>
                      {prioritySpotlight.badge}
                    </Text>
                  </View>
                  <Text style={styles.spotlightArea}>{prioritySpotlight.job.area}</Text>
                </View>
                <Text numberOfLines={1} style={styles.spotlightTitle}>
                  {prioritySpotlight.job.title}
                </Text>
                <Text numberOfLines={2} style={styles.spotlightDesc}>
                  {prioritySpotlight.job.issue_description}
                </Text>
                <View style={styles.spotlightFooter}>
                  <Text style={[styles.spotlightCtaText, { color: prioritySpotlight.tone }]}>
                    {prioritySpotlight.cta}
                  </Text>
                  <ChevronRight size={15} color={prioritySpotlight.tone} strokeWidth={2.4} />
                </View>
              </Pressable>
            ) : null}

            {/* 5. Crisp 2x2 Performance Grid (Zero elevation -> zero Android grey hold box) */}
            {data ? (
              <View style={styles.grid}>
                <View style={styles.gridRow}>
                  <Metric
                    icon={Briefcase}
                    tint={Colors.surfaceTint}
                    color={Colors.primaryBright}
                    label={t('workerActiveJobs')}
                    value={number(data.active)}
                    onPress={() =>
                      router.push({ pathname: '/(worker)/jobs', params: { tab: 'active' } })
                    }
                  />
                  <Metric
                    icon={CircleCheck}
                    tint={Colors.successBg}
                    color={Colors.success}
                    label={t('earningsCompleted')}
                    value={number(data.completed)}
                    onPress={() =>
                      router.push({ pathname: '/(worker)/jobs', params: { tab: 'completed' } })
                    }
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push('/(worker)/worker-earnings');
                  }}
                  style={({ pressed }) => [
                    styles.feeOwedCard,
                    pressed && styles.metricCardHeld,
                  ]}>
                  <View
                    style={[
                      styles.metricIconBadge,
                      {
                        backgroundColor:
                          (data.platformFeeOwed ?? 0) > 0 ? Colors.warningBg : Colors.successBg,
                      },
                    ]}>
                    <Receipt
                      size={17}
                      color={(data.platformFeeOwed ?? 0) > 0 ? Colors.amber : Colors.success}
                    />
                  </View>
                  <View style={styles.feeOwedCopy}>
                    <Text style={styles.metricLabel}>{t('workerPlatformFeeOwed')}</Text>
                    <Text numberOfLines={1} style={styles.feeOwedHint}>
                      {data.platformFeeOwed === 0
                        ? t('workerPlatformFeeSettled')
                        : t('workerPlatformFeeHint')}
                    </Text>
                  </View>
                  <View style={styles.feeOwedRight}>
                    <Text
                      style={[
                        styles.feeOwedValue,
                        (data.platformFeeOwed ?? 0) > 0 && { color: Colors.amber },
                      ]}>
                      {data.platformFeeOwed === null ? '—' : money(data.platformFeeOwed)}
                    </Text>
                    <ChevronRight size={15} color={Colors.textMuted} />
                  </View>
                </Pressable>
              </View>
            ) : null}

            {/* 6. Upcoming Job (Standard Baas Booking Card Template with Stage Tracker) */}
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {t('workerUpcomingJob')}
              </Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/(worker)/jobs', params: { tab: 'active' } });
                }}>
                <Text style={styles.sectionAction}>{t('tabJobs')}</Text>
              </Pressable>
            </View>

            {data?.upcoming ? (
              <View style={[bookingCardStyles.jobCard, styles.flatCardShadowless]}>
                <View style={bookingCardStyles.jobTopLine}>
                  <Text numberOfLines={2} style={bookingCardStyles.jobTitle}>
                    {data.upcoming.title}
                  </Text>
                  <View
                    style={[
                      bookingCardStyles.statusBadge,
                      {
                        backgroundColor:
                          data.upcoming.status === 'in_progress'
                            ? Colors.surfaceTint
                            : Colors.successBg,
                      },
                    ]}>
                    <Text
                      style={[
                        bookingCardStyles.statusBadgeText,
                        {
                          color:
                            data.upcoming.status === 'in_progress'
                              ? Colors.primaryBright
                              : Colors.success,
                        },
                      ]}>
                      {t(data.upcoming.status === 'in_progress' ? 'directInProgress' : 'directConfirmed')}
                    </Text>
                  </View>
                </View>

                <View style={bookingCardStyles.metaChipsRow}>
                  <View style={bookingCardStyles.metaChip}>
                    <MapPin size={12} color={Colors.textSecondary} />
                    <Text numberOfLines={1} style={bookingCardStyles.metaChipText}>
                      {data.upcoming.area}
                    </Text>
                  </View>
                  {upcomingFormatted ? (
                    <View style={bookingCardStyles.metaChip}>
                      <CalendarClock size={12} color={Colors.primaryBright} />
                      <Text numberOfLines={1} style={bookingCardStyles.metaChipText}>
                        {upcomingFormatted}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {data.upcoming.totalLkr != null ? (
                  <View style={bookingCardStyles.budgetRow}>
                    <Text style={bookingCardStyles.budgetLabel}>{t('totalEstimate')}</Text>
                    <Text style={bookingCardStyles.budgetVal}>
                      {money(Math.round(data.upcoming.totalLkr * 100))}
                    </Text>
                  </View>
                ) : null}

                <BookingProgressTracker
                  workerName={data.upcoming.area}
                  stages={DIRECT_TRACKER_STAGES}
                  stageIndex={data.upcoming.status === 'in_progress' ? 3 : 1}
                  stageTitleKey={
                    data.upcoming.status === 'in_progress' ? 'directInProgress' : 'directConfirmed'
                  }
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/booking-detail', params: { requestId: data.upcoming!.id } });
                  }}
                  style={bookingCardStyles.viewDetailRow}>
                  <Text style={bookingCardStyles.viewDetailText}>{t('directRequestDetails')}</Text>
                  <ChevronRight size={14} color={Colors.primaryBright} />
                </Pressable>

                <View style={bookingCardStyles.actionsStack}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/chat/[id]', params: { id: data.upcoming!.id, direct: '1' } });
                    }}
                    style={bookingCardStyles.primaryFullBtn}>
                    <MessageSquare size={15} color={Colors.textInverse} />
                    <Text style={bookingCardStyles.primaryFullBtnText}>{t('openChat')}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/(worker)/jobs', params: { tab: 'gigs' } });
                }}
                style={styles.emptyScheduleCard}>
                <View style={styles.emptyScheduleIcon}>
                  <CalendarClock size={20} color={Colors.primaryBright} />
                </View>
                <View style={styles.emptyScheduleCopy}>
                  <Text style={styles.emptyScheduleTitle}>{t('workerNoUpcomingJob')}</Text>
                  <Text style={styles.emptyScheduleSub}>{t('workerUpcomingEmptySub')}</Text>
                </View>
                <ChevronRight size={17} color={Colors.textMuted} />
              </Pressable>
            )}

            {/* 7. Priority Open Gigs Near You (Emergency & Urgent first, tap any card to enlarge & send offer) */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderCopy}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {t('workerOpenGigsHomeTitle')}
                </Text>
                <Text style={styles.sectionSubHint}>{t('workerNearbyMatchedHint')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/(worker)/jobs', params: { tab: 'gigs' } });
                }}>
                <Text style={styles.sectionAction}>{t('workerSeeAll')}</Text>
              </Pressable>
            </View>

            <View style={styles.gigsPreviewList}>
              {openGigsPreview.map((gig) => {
                const isEmergency = gig.urgency === 'emergency';
                const isUrgent = gig.urgency === 'urgent';
                const sentQuoteLkr = workerOfferByGigId.get(gig.id);
                const ContactIcon =
                  gig.contactPreference === 'whatsapp'
                    ? MessageCircle
                    : gig.contactPreference === 'phone'
                      ? Phone
                      : MessageSquare;

                return (
                  <Pressable
                    key={gig.id}
                    accessibilityRole="button"
                    onPress={() => {
                      hapticLight();
                      setSelectedGig(gig);
                    }}
                    style={({ pressed }) => [
                      styles.gigPreviewCard,
                      isEmergency && styles.gigPreviewEmergency,
                      isUrgent && styles.gigPreviewUrgent,
                      pressed && { opacity: 0.92 },
                    ]}>
                    <View style={styles.gigTopRow}>
                      <View style={styles.gigTopBadges}>
                        <View style={styles.gigCategoryChip}>
                          <Text style={styles.gigCategoryText}>
                            {getCategoryLabel(gig.categorySlug, gig.categoryName, language)}
                          </Text>
                        </View>
                        {isEmergency ? (
                          <View style={styles.gigEmergencyChip}>
                            <Zap size={11} color={Colors.danger} fill={Colors.danger} />
                            <Text style={styles.gigEmergencyText}>{t('priorityEmergency')}</Text>
                          </View>
                        ) : isUrgent ? (
                          <View style={styles.gigUrgentChip}>
                            <Flame size={11} color={Colors.amber} />
                            <Text style={styles.gigUrgentText}>{t('priorityUrgent')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.gigPostedText}>{gig.postedAgoLabel}</Text>
                    </View>

                    <Text numberOfLines={2} style={styles.gigTitle}>
                      {gig.title}
                    </Text>
                    <Text numberOfLines={2} style={styles.gigDesc}>
                      {gig.description}
                    </Text>

                    <View style={styles.gigMetaStrip}>
                      <View style={styles.gigMetaPair}>
                        <MapPin size={12} color={Colors.primary} />
                        <Text numberOfLines={1} style={styles.gigMetaText}>
                          {gig.area} · {gig.distanceKm.toFixed(1)} km
                        </Text>
                        <Text style={styles.gigMetaText}>·</Text>
                        <ContactIcon size={12} color={Colors.textSecondary} />
                        <Text numberOfLines={1} style={styles.gigMetaText}>
                          {t(contactPreferenceLabelKey(gig.contactPreference))}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.gigBottomBar}>
                      <View>
                        <Text style={styles.gigBudgetEyebrow}>{t('gigBudgetRange')}</Text>
                        <Text style={styles.gigBudgetText}>
                          {formatLkr(gig.budgetMinLkr)}–{formatLkr(gig.budgetMaxLkr)}
                        </Text>
                      </View>
                      {sentQuoteLkr ? (
                        <View style={styles.gigOfferSentPill}>
                          <CircleCheck size={13} color={Colors.success} />
                          <Text style={styles.gigOfferSentText}>
                            {t('gigOfferAlreadySentBadge')} · {formatLkr(sentQuoteLkr)}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.gigViewOfferPill}>
                          <Text style={styles.gigViewOfferText}>{t('gigViewAndOfferBtn')}</Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* 8. Reputation & Past Work Showcase Card */}
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t('workerPerformanceOverview')}
            </Text>
            <View style={styles.showcaseCard}>
              <Pressable
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/worker-reviews', params: { workerId } });
                }}
                style={styles.showcaseTopRow}>
                <View style={styles.showcaseRatingBadge}>
                  <Star size={16} color={Colors.amber} fill={Colors.amber} />
                  <Text style={styles.showcaseRatingNum}>
                    {effectiveWorkerRating(
                      data?.rating,
                      data?.completed,
                      data?.reviewCount
                    ).toLocaleString(`${language}-LK`, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}
                  </Text>
                </View>
                <View style={styles.showcaseCopy}>
                  <Text style={styles.showcaseTitle}>
                    {data?.reviewCount
                      ? `${data.reviewCount} ${t('customerReviewsCount')}`
                      : t('workerPerformanceOverview')}
                  </Text>
                  <Text numberOfLines={1} style={styles.showcaseSub}>
                    {t('workerReviewsHint')}
                  </Text>
                </View>
                <ChevronRight size={17} color={Colors.textMuted} />
              </Pressable>

              <View style={styles.showcaseDivider} />

              <Pressable
                onPress={() => {
                  hapticLight();
                  router.push('/manage-portfolio' as never);
                }}
                style={styles.showcaseBottomRow}>
                <View style={styles.showcasePortfolioLeft}>
                  <View style={styles.showcaseImagesBadge}>
                    <Images size={15} color={Colors.primary} />
                  </View>
                  <View style={styles.showcaseCopy}>
                    <Text style={styles.showcaseTitle}>{t('pastWork')}</Text>
                    <Text style={styles.showcaseSub}>
                      {portfolioThumbs.length} {t('attachedCount')}
                    </Text>
                  </View>
                </View>

                {portfolioThumbs.length > 0 ? (
                  <View style={styles.miniThumbStrip}>
                    {portfolioThumbs.slice(0, 3).map((uri, i) => (
                      <Image
                        key={`${uri}-${i}`}
                        source={{ uri }}
                        style={styles.miniThumb}
                        contentFit="cover"
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.showcaseManagePill}>
                    <Sparkles size={12} color={Colors.primary} />
                    <Text style={styles.showcaseManageText}>{t('addPhotos')}</Text>
                  </View>
                )}
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>

      <GigDetailModal
        gig={selectedGig}
        visible={Boolean(selectedGig)}
        onClose={() => setSelectedGig(null)}
        workerView
        workerId={workerId ?? 'worker-local'}
        workerName={displayName}
        workerAvatar={profile?.avatarUrl ?? null}
        workerCategory={workerPrimaryCategoryName}
        workerRating={effectiveWorkerRating(data?.rating, data?.completed, data?.reviewCount)}
      />
    </>
  );
}

function Metric({
  icon: Icon,
  tint,
  color,
  label,
  value,
  onPress,
}: {
  icon: LucideIcon;
  tint: string;
  color: string;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const scale = useSharedValue(1);
  const [holding, setHolding] = useState(false);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const cardInner = (
    <View style={[styles.metricCard, holding && styles.metricCardHeld]}>
      <View style={styles.metricTopRow}>
        <View style={[styles.metricIconBadge, { backgroundColor: tint }]}>
          <Icon size={17} color={color} strokeWidth={2.2} />
        </View>
        {onPress ? <ChevronRight size={14} color={Colors.textMuted} /> : null}
      </View>
      <Text numberOfLines={1} style={styles.metricLabel}>
        {label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>
        {value}
      </Text>
    </View>
  );

  if (!onPress) {
    return <View style={styles.grow}>{cardInner}</View>;
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPressIn={() => {
        setHolding(true);
        scale.value = withSpring(0.975, { damping: 18, stiffness: 340 });
      }}
      onPressOut={() => {
        setHolding(false);
        scale.value = withSpring(1, { damping: 18, stiffness: 340 });
      }}
      onPress={() => {
        hapticLight();
        onPress();
      }}
      style={[styles.grow, animStyle]}>
      {cardInner}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 760,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  locationBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minWidth: 0,
  },
  locationPinCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  verifiedEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: Colors.primaryBright,
    textTransform: 'uppercase',
  },
  locationAreaTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  locationStreetSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 0,
  },
  profileChipBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  profileChipImg: {
    width: '100%',
    height: '100%',
  },
  profileChipText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.primary,
  },
  heroBlock: {
    gap: 2,
  },
  heroSub: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 27,
    lineHeight: 33,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  availabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
  },
  availabilityLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  statusDotRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statusDotCore: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  availabilityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  availabilityTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  availabilitySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  heroBanner: {
    borderRadius: 22,
    backgroundColor: '#1D4ED8',
    padding: Spacing.xl,
    gap: Spacing.md,
    overflow: 'hidden',
    position: 'relative',
  },
  heroOrbTopRight: {
    position: 'absolute',
    top: -36,
    right: -12,
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  heroOrbBottomRight: {
    position: 'absolute',
    bottom: -32,
    right: 40,
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  heroBannerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroEyebrowText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
  },
  heroEarningsAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textInverse,
    letterSpacing: -0.6,
  },
  heroRequestsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    flexShrink: 0,
  },
  heroRequestsText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  heroFooterLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  heroFooterLinkText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.92)',
  },
  heroSimPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  heroSimText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.88)',
  },
  spotlightCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: 6,
  },
  spotlightTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  spotlightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
  },
  spotlightDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  spotlightBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  spotlightArea: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  spotlightTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  spotlightDesc: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  spotlightFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
    marginTop: 2,
  },
  spotlightCtaText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
  },
  grow: { flex: 1, minWidth: 0 },
  stack: { gap: Spacing.md },
  grid: { gap: Spacing.sm },
  gridRow: { flexDirection: 'row', gap: Spacing.sm },
  metricCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  metricCardHeld: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  feeOwedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  feeOwedCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  feeOwedHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  feeOwedRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  feeOwedValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textPrimary,
  },
  metricTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  metricIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  metricValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textPrimary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  sectionHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  sectionSubHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  sectionAction: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  flatCardShadowless: {
    shadowOpacity: 0,
    elevation: 0,
  },
  emptyScheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
  },
  emptyScheduleIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyScheduleCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  emptyScheduleTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  emptyScheduleSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  gigsPreviewList: {
    gap: Spacing.sm,
  },
  gigPreviewCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    gap: 10,
  },
  gigPreviewEmergency: {
    borderColor: Colors.borderError,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.danger,
  },
  gigPreviewUrgent: {
    borderColor: '#FDE68A',
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.amber,
  },
  gigTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  gigTopBadges: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  gigCategoryChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  gigCategoryText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  gigEmergencyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.dangerBg,
  },
  gigEmergencyText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.danger,
  },
  gigUrgentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  gigUrgentText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.amber,
  },
  gigPostedText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  gigTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  gigDesc: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  gigMetaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gigMetaPair: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gigMetaText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  gigBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceMuted,
  },
  gigBudgetEyebrow: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  gigBudgetText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.success,
  },
  gigViewOfferPill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
  },
  gigViewOfferText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
  },
  gigOfferSentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  gigOfferSentText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.success,
  },
  showcaseCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  showcaseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  showcaseRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  showcaseRatingNum: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  showcaseCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  showcaseTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  showcaseSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  showcaseDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.lg,
  },
  showcaseBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  showcasePortfolioLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  showcaseImagesBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniThumbStrip: {
    flexDirection: 'row',
    gap: 4,
  },
  miniThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: Colors.surface,
  },
  showcaseManagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  showcaseManageText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
});
