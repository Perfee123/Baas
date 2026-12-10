import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { markUnreadNotificationsByFilter } from '@/components/home/NotificationsSheet';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { bookingCardStyles } from '@/components/marketplace/bookingCardStyles';
import { GigDetailModal } from '@/components/marketplace/GigDetailModal';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { getCategoryLabel, type TranslationKey } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  bookingStatusLabel,
  type BookingList,
  type DirectBookingListItem,
  listDirectBookings,
} from '@/lib/directBookings';
import {
  buildWorkerOpenGigs,
  type GigSortOption,
  type GigUrgency,
  type OpenCustomerGig,
  sortAndFilterWorkerGigs,
} from '@/lib/openGigs';
import { contactPreferenceLabelKey } from '@/utils/contactLinks';
import { hapticLight, hapticSelect } from '@/utils/haptics';
import { formatLkr, formatLkrMinorUnits } from '@/utils/validation';
import { DirectBookingList } from './DirectBookingList';

export const WorkerApplicationContext = createContext<{
  data?: WorkerApplication | null;
  loading: boolean;
  failed: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
} | null>(null);

type JobsTabKey = 'gigs' | 'incoming' | 'active';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function WorkerHappeningCard({
  booking,
  isCarousel,
  cardWidth,
  eyebrowLabel,
  statusLabel,
  hintLabel,
  onPress,
}: {
  booking: DirectBookingListItem;
  isCarousel: boolean;
  cardWidth: number;
  eyebrowLabel: string;
  statusLabel: string;
  hintLabel: string;
  onPress: () => void;
}) {
  const { language, t } = useLanguage();
  const scale = useSharedValue(1);
  const beacon = useSharedValue(0);

  useEffect(() => {
    beacon.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [beacon]);

  const cardPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const beaconRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + beacon.value * 0.55 }],
    opacity: 0.45 - beacon.value * 0.4,
  }));

  const partyName = booking.participant?.customer_name || t('directCustomer');
  const avatar = booking.participant?.customer_avatar_url;
  const quote = booking.booking_quotations?.[0];
  const validQuote = quote?.decision !== 'declined' ? quote : undefined;
  const schedule = validQuote?.proposed_schedule ?? booking.scheduled_for;
  const scheduleStr = schedule
    ? new Date(schedule).toLocaleString(`${language}-LK`, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Colombo',
      })
    : booking.area;

  return (
    <AnimatedPressable
      onPress={() => {
        hapticLight();
        onPress();
      }}
      onPressIn={() => {
        scale.value = withTiming(0.985, { duration: 70 });
      }}
      onPressOut={() => {
        scale.value = withTiming(1, { duration: 90 });
      }}
      style={[
        styles.liveCard,
        isCarousel && { width: cardWidth, marginBottom: 0 },
        cardPressStyle,
      ]}>
      <View style={styles.liveHeaderStrip}>
        <View style={styles.liveEyebrowRow}>
          <View style={styles.liveBeaconSlot}>
            <Animated.View style={[styles.liveBeaconRing, beaconRingStyle]} />
            <View style={styles.liveBeaconCore} />
          </View>
          <Text numberOfLines={1} style={styles.liveEyebrow}>
            {eyebrowLabel}
          </Text>
        </View>

        <View style={styles.inProgressPill}>
          <Text numberOfLines={1} style={styles.inProgressText}>
            {statusLabel}
          </Text>
        </View>
      </View>

      <View style={styles.liveCardBody}>
        <View style={styles.liveWorkerRow}>
          <View style={styles.liveAvatarWrap}>
            <View style={styles.liveAvatarFallback}>
              <Text style={styles.liveAvatarInitials}>
                {partyName.trim().slice(0, 2).toUpperCase()}
              </Text>
              {avatar ? (
                <Image
                  source={{ uri: avatar }}
                  style={styles.liveAvatar}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : null}
            </View>
            <View style={styles.liveOnlineBadge} />
          </View>

          <View style={styles.liveWorkerMeta}>
            <Text numberOfLines={1} style={styles.liveName}>
              {booking.title}
            </Text>
            <View style={styles.liveWorkerSubRow}>
              <Text numberOfLines={1} style={styles.liveRole}>
                {partyName} · {booking.area}
              </Text>
              <BadgeCheck size={13} color={Colors.primaryBright} style={styles.liveVerifiedIcon} />
            </View>
          </View>

          {validQuote ? (
            <View style={styles.livePriceBadge}>
              <Text numberOfLines={1} style={styles.livePriceText}>
                {formatLkrMinorUnits(Math.round(validQuote.total_lkr * 100), `${language}-LK`)}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.etaBox}>
          <Clock size={14} color={Colors.success} style={styles.etaIcon} />
          <Text numberOfLines={1} style={styles.etaText}>
            {scheduleStr}
          </Text>
          <View style={styles.liveOverviewHint}>
            <Text numberOfLines={1} style={styles.liveOverviewHintText}>
              {hintLabel}
            </Text>
            <ChevronRight size={13} color={Colors.primary} style={styles.etaIcon} />
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
}

export function WorkerRequestsScreen({
  title,
  list,
  chat,
  bookingTabs,
  jobsTabs,
  initialBookingTab = 'active',
  initialJobsTab = 'gigs',
  initialAcceptedFilter = 'active',
  initialShowDeclined = false,
}: {
  title: TranslationKey;
  list: BookingList;
  chat?: boolean;
  bookingTabs?: boolean;
  jobsTabs?: boolean;
  initialBookingTab?: 'active' | 'completed' | 'cancelled';
  initialJobsTab?: JobsTabKey;
  initialAcceptedFilter?: 'active' | 'completed';
  initialShowDeclined?: boolean;
}) {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const { t, language } = useLanguage();
  const { client, profile } = useAuth();
  const { categories, jobs, publicGigs, gigOffers, refreshMarketplace } = useAppState();
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [bookingTab, setBookingTab] = useState(initialBookingTab);
  const [jobsTab, setJobsTab] = useState<JobsTabKey>(initialJobsTab);
  const [acceptedFilter, setAcceptedFilter] = useState<'active' | 'completed'>(initialAcceptedFilter);
  const [showDeclinedOnly, setShowDeclinedOnly] = useState(initialShowDeclined);

  // Open Gigs Filters (normal UI pattern + worker trade matching)
  const [gigSearch, setGigSearch] = useState('');
  const [gigCategoryFilter, setGigCategoryFilter] = useState<string>('all');
  const [myTradeOnly, setMyTradeOnly] = useState(false);
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'urgent_plus' | GigUrgency>('all');
  const [gigSortBy, setGigSortBy] = useState<GigSortOption>('priority');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Draft values inside the Filter Sheet
  const [draftSortBy, setDraftSortBy] = useState<GigSortOption>('priority');
  const [draftUrgency, setDraftUrgency] = useState<'all' | 'urgent_plus' | GigUrgency>('all');
  const [draftCategory, setDraftCategory] = useState<string>('all');
  const [draftMyTradeOnly, setDraftMyTradeOnly] = useState(false);

  // Enlarged Gig modal + Worker Chats live sheet
  const [selectedGig, setSelectedGig] = useState<OpenCustomerGig | null>(null);
  const [selectedLiveBooking, setSelectedLiveBooking] = useState<DirectBookingListItem | null>(null);
  const [refreshingGigs, setRefreshingGigs] = useState(false);

  const handleRefreshGigs = useCallback(async () => {
    if (refreshingGigs) return;
    hapticLight();
    setRefreshingGigs(true);
    try {
      await refreshMarketplace();
    } finally {
      setRefreshingGigs(false);
    }
  }, [refreshMarketplace, refreshingGigs]);

  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;
  const approved = worker?.verification === 'approved';

  // Fetch live active jobs for Worker Chats "Happening Now" banner
  const readLiveWorkerBookings = useCallback(async () => {
    if (!chat || !worker?.id || !approved) return [] as DirectBookingListItem[];
    const res = await listDirectBookings(client, 'active', 6, 'bookings', { workerId: worker.id });
    return res.bookings.filter((b) =>
      ['in_progress', 'confirmed', 'awaiting_customer_confirmation'].includes(b.status)
    );
  }, [approved, chat, client, worker?.id]);

  const liveQuery = useFocusedBookingQuery(readLiveWorkerBookings, 30000);
  const liveBookings = useMemo(() => liveQuery.data ?? [], [liveQuery.data]);

  useFocusEffect(
    useCallback(() => {
      void refreshMarketplace();
      if (!approved) return;
      void markUnreadNotificationsByFilter(
        client,
        chat
          ? { kinds: ['message_received'] }
          : {
              excludeKinds: [
                'message_received',
                'verification_approved',
                'verification_rejected',
              ],
            }
      );
    }, [approved, chat, client, refreshMarketplace])
  );

  const workerCategorySlugs = useMemo(() => {
    const ids = new Set(worker?.category_ids ?? []);
    return categories.filter((c) => ids.has(c.id)).map((c) => c.slug);
  }, [categories, worker?.category_ids]);

  const workerPrimaryCategoryName = useMemo(() => {
    const firstId = worker?.category_ids?.[0];
    return categories.find((c) => c.id === firstId)?.name ?? 'Specialist';
  }, [categories, worker?.category_ids]);

  const openGigs = useMemo(
    () => buildWorkerOpenGigs(publicGigs, worker?.location_area ?? profile?.homeAddress),
    [profile?.homeAddress, publicGigs, worker?.location_area]
  );
  const filteredGigs = useMemo(
    () =>
      sortAndFilterWorkerGigs(openGigs, {
        search: gigSearch,
        categorySlug: gigCategoryFilter,
        myTradeSlugs: workerCategorySlugs,
        myTradeOnly,
        urgencyFilter,
        sortBy: gigSortBy,
      }),
    [gigCategoryFilter, gigSearch, gigSortBy, myTradeOnly, openGigs, urgencyFilter, workerCategorySlugs]
  );

  const gigCategories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const gig of openGigs) {
      if (!seen.has(gig.categorySlug)) {
        seen.set(gig.categorySlug, gig.categoryName);
      }
    }
    const tradeSet = new Set(workerCategorySlugs.map((s) => s.toLowerCase()));
    const sortedEntries = [...seen.entries()].sort((a, b) => {
      const aMine = tradeSet.has(a[0].toLowerCase()) ? 1 : 0;
      const bMine = tradeSet.has(b[0].toLowerCase()) ? 1 : 0;
      return bMine - aMine;
    });
    return [
      { slug: 'all', label: t('chatsAllFilter') },
      ...sortedEntries.map(([slug, name]) => ({
        slug,
        label: getCategoryLabel(slug, name, language),
      })),
    ];
  }, [language, openGigs, t, workerCategorySlugs]);

  const workerOfferByGigId = useMemo(() => {
    const map = new Map<string, number>();
    const wId = worker?.id ?? 'worker-local';
    for (const offer of gigOffers) {
      if (offer.workerId === wId || offer.workerId === 'worker-local') {
        map.set(offer.gigId, offer.quotedLkr);
      }
    }
    return map;
  }, [gigOffers, worker?.id]);

  const acceptedOngoingGigs = useMemo(() => {
    const wId = worker?.id ?? 'worker-local';
    const gigById = new Map<string, OpenCustomerGig>();
    for (const g of openGigs) gigById.set(g.id, g);

    const items: {
      id: string;
      gig: OpenCustomerGig;
      quotedLkr: number;
      scheduleLabel: string;
      status: 'accepted' | 'in_progress';
    }[] = [];
    const seenGigIds = new Set<string>();

    for (const offer of gigOffers) {
      if (offer.status !== 'accepted') continue;
      if (offer.workerId !== wId && offer.workerId !== 'worker-local') continue;
      if (seenGigIds.has(offer.gigId)) continue;
      seenGigIds.add(offer.gigId);

      const matchedJob = jobs.find((j) => j.id === offer.gigId);
      const baseGig = gigById.get(offer.gigId);
      const gig: OpenCustomerGig = baseGig ?? {
        id: offer.gigId,
        title: matchedJob?.title ?? offer.workerCategory,
        description: matchedJob?.description ?? offer.note,
        categorySlug: (matchedJob?.categoryName ?? offer.workerCategory).toLowerCase().replace(/\s+/g, '-'),
        categoryName: matchedJob?.categoryName ?? offer.workerCategory,
        area: matchedJob?.address?.split(',').slice(-1)[0]?.trim() || 'Colombo',
        address: matchedJob?.address ?? 'Colombo',
        distanceKm: 2.0,
        budgetMinLkr: offer.quotedLkr,
        budgetMaxLkr: offer.quotedLkr,
        priorityBoostLkr: matchedJob?.priorityBoostLkr ?? 0,
        timelineLabel: offer.etaLabel,
        urgency: 'normal',
        contactPreference: 'in_app',
        customerName: t('directCustomer'),
        customerPhone: '',
        customerVerified: true,
        customerCompletedJobs: 1,
        postedAgoLabel: '',
        postedAtMs: Date.parse(offer.createdAt) || Date.now(),
        responsesCount: 1,
        photoUrls: matchedJob?.photoUrls ?? [],
        notes: offer.note,
      };

      items.push({
        id: offer.id,
        gig,
        quotedLkr: offer.quotedLkr,
        scheduleLabel: offer.etaLabel,
        status: matchedJob?.status === 'in_progress' ? 'in_progress' : 'accepted',
      });
    }

    for (const job of jobs) {
      if (job.workerId !== wId && job.workerId !== 'worker-local') continue;
      if (!['accepted', 'in_progress', 'awaiting_confirmation'].includes(job.status)) continue;
      if (job.bookingType !== 'public_post' && !job.id.startsWith('gig-')) continue;
      if (seenGigIds.has(job.id)) continue;
      seenGigIds.add(job.id);

      const quoted = job.budgetLkr ?? Math.round(job.hourlyRateLkr * job.estimatedHours);
      const gig: OpenCustomerGig = gigById.get(job.id) ?? {
        id: job.id,
        title: job.title,
        description: job.description,
        categorySlug: job.categoryName.toLowerCase().replace(/\s+/g, '-'),
        categoryName: job.categoryName,
        area: job.address.split(',').slice(-1)[0]?.trim() || 'Colombo',
        address: job.address,
        distanceKm: 2.0,
        budgetMinLkr: quoted,
        budgetMaxLkr: quoted,
        priorityBoostLkr: job.priorityBoostLkr,
        timelineLabel: `${job.scheduledDateLabel} · ${job.scheduledTimeLabel}`,
        urgency: job.priorityBoostLkr >= 1000 ? 'emergency' : job.priorityBoostLkr > 0 ? 'urgent' : 'normal',
        contactPreference: 'in_app',
        customerName: t('directCustomer'),
        customerPhone: '',
        customerVerified: true,
        customerCompletedJobs: 1,
        postedAgoLabel: '',
        postedAtMs: Date.parse(job.createdAt) || Date.now(),
        responsesCount: 1,
        photoUrls: job.photoUrls ?? [],
      };

      items.push({
        id: job.id,
        gig,
        quotedLkr: quoted,
        scheduleLabel: `${job.scheduledDateLabel} · ${job.scheduledTimeLabel}`,
        status: job.status === 'in_progress' ? 'in_progress' : 'accepted',
      });
    }

    return items;
  }, [gigOffers, jobs, openGigs, t, worker?.id]);

  const activeFilterCount =
    (myTradeOnly ? 1 : 0) +
    (urgencyFilter !== 'all' ? 1 : 0) +
    (gigCategoryFilter !== 'all' ? 1 : 0) +
    (gigSortBy !== 'priority' ? 1 : 0);

  function openFiltersSheet() {
    hapticLight();
    setDraftSortBy(gigSortBy);
    setDraftUrgency(urgencyFilter);
    setDraftCategory(gigCategoryFilter);
    setDraftMyTradeOnly(myTradeOnly);
    setFilterSheetOpen(true);
  }

  function applyFiltersSheet() {
    hapticSelect();
    setGigSortBy(draftSortBy);
    setUrgencyFilter(draftUrgency);
    setGigCategoryFilter(draftCategory);
    setMyTradeOnly(draftMyTradeOnly);
    setFilterSheetOpen(false);
  }

  function resetFiltersSheet() {
    hapticLight();
    setDraftSortBy('priority');
    setDraftUrgency('all');
    setDraftCategory('all');
    setDraftMyTradeOnly(false);
    setGigSortBy('priority');
    setUrgencyFilter('all');
    setGigCategoryFilter('all');
    setMyTradeOnly(false);
    setGigSearch('');
    setFilterSheetOpen(false);
  }

  const activeList: BookingList = chat
    ? chatFilter
    : bookingTabs
      ? bookingTab
      : jobsTabs
        ? showDeclinedOnly
          ? 'rejected'
          : jobsTab === 'active'
            ? acceptedFilter
            : jobsTab === 'gigs'
              ? 'active'
              : jobsTab
        : list;

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.md,
            paddingBottom: insets.bottom + 108,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* Clean Header (Matches User Chats & Bookings screens cleanly without extra icon box) */}
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {t(title)}
          </Text>
        </View>

        {application?.loading ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
        {application?.failed ? (
          <View style={styles.bannerStack}>
            <StatusBanner
              message={t(
                application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed'
              )}
            />
            <Button
              label={t('retry')}
              variant="outline"
              onPress={() => void application.refresh()}
            />
          </View>
        ) : null}

        {approved ? (
          <>
            {bookingTabs ? (
              <SegmentedControl
                value={bookingTab}
                onChange={setBookingTab}
                options={[
                  { key: 'active', label: t('activeTab') },
                  { key: 'completed', label: t('completedTab') },
                  { key: 'cancelled', label: t('showCancelledBtn') },
                ]}
              />
            ) : jobsTabs ? (
              <View style={styles.tabsStack}>
                {/* Strictly 3 Primary Tabs ordered: Open Gigs -> Requests -> Accepted */}
                <SegmentedControl
                  value={jobsTab}
                  onChange={(next) => {
                    setJobsTab(next);
                    if (next === 'gigs') {
                      setShowDeclinedOnly(false);
                    }
                  }}
                  options={[
                    { key: 'gigs', label: t('workerOpenGigsTab') },
                    { key: 'incoming', label: t('workerPendingRequestsShort') },
                    { key: 'active', label: t('workerAcceptedTab') },
                  ]}
                />

                {/* Sub-bar: Order -> Active / Completed + Show Declined ("like how it was before") */}
                {jobsTab !== 'gigs' ? (
                  <View style={styles.subBarRow}>
                    {jobsTab === 'active' ? (
                      <View style={styles.subFilterChipsLeft}>
                        <Pressable
                          onPress={() => {
                            hapticSelect();
                            setShowDeclinedOnly(false);
                            setAcceptedFilter('active');
                          }}
                          style={[
                            styles.inboxChip,
                            !showDeclinedOnly && acceptedFilter === 'active' && styles.inboxChipActive,
                          ]}>
                          <Text
                            style={[
                              styles.inboxChipText,
                              !showDeclinedOnly &&
                                acceptedFilter === 'active' &&
                                styles.inboxChipTextActive,
                            ]}>
                            {t('activeTab')}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => {
                            hapticSelect();
                            setShowDeclinedOnly(false);
                            setAcceptedFilter('completed');
                          }}
                          style={[
                            styles.inboxChip,
                            !showDeclinedOnly &&
                              acceptedFilter === 'completed' &&
                              styles.inboxChipActive,
                          ]}>
                          <Text
                            style={[
                              styles.inboxChipText,
                              !showDeclinedOnly &&
                                acceptedFilter === 'completed' &&
                                styles.inboxChipTextActive,
                            ]}>
                            {t('completedTab')}
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.subFilterChipsLeft}>
                        <Text style={styles.subBarHint}>
                          {showDeclinedOnly ? t('workerDeclinedTab') : t('workerPendingRequestsShort')}
                        </Text>
                      </View>
                    )}

                    {/* Cancel / Declined Toggle Pill (exact customer bookings.tsx pattern) */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: showDeclinedOnly }}
                      onPress={() => {
                        hapticSelect();
                        setShowDeclinedOnly((prev) => !prev);
                      }}
                      style={[
                        styles.declinedTogglePill,
                        showDeclinedOnly && styles.declinedTogglePillActive,
                      ]}>
                      <AlertTriangle
                        size={12}
                        color={showDeclinedOnly ? Colors.textInverse : Colors.danger}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.declinedToggleText,
                          showDeclinedOnly && styles.declinedToggleTextActive,
                        ]}>
                        {t(showDeclinedOnly ? 'showingDeclinedBtn' : 'showDeclinedBtn')}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {/* Search bar for Requests & Accepted & Declined tabs */}
                {jobsTab !== 'gigs' ? (
                  <View style={styles.searchPill}>
                    <Search size={17} color={Colors.textMuted} />
                    <TextInput
                      accessibilityLabel={t('searchConversationsPlaceholder')}
                      placeholder={t('searchConversationsPlaceholder')}
                      placeholderTextColor={Colors.textMuted}
                      value={search}
                      onChangeText={setSearch}
                      returnKeyType="search"
                      style={styles.searchInput}
                    />
                    {search ? (
                      <Pressable onPress={() => setSearch('')} hitSlop={8}>
                        <X size={16} color={Colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Chat Screen Toolbar + "Happening Now" Live Card (Matches Customer ChatsScreen) */}
            {chat ? (
              <View style={styles.chatToolbar}>
                <View style={styles.searchPill}>
                  <Search size={17} color={Colors.textMuted} />
                  <TextInput
                    accessibilityLabel={t('searchConversationsPlaceholder')}
                    placeholder={t('searchConversationsPlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    value={search}
                    onChangeText={setSearch}
                    returnKeyType="search"
                    style={styles.searchInput}
                  />
                  {search ? (
                    <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel={t('cancel')}>
                      <X size={16} color={Colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.subFilterRow}>
                  {(['all', 'active', 'completed'] as const).map((key) => {
                    const selected = chatFilter === key;
                    const label =
                      key === 'all'
                        ? t('chatsAllFilter')
                        : key === 'active'
                          ? t('activeTab')
                          : t('completedTab');
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          hapticSelect();
                          setChatFilter(key);
                        }}
                        style={[styles.inboxChip, selected && styles.inboxChipActive]}>
                        <Text style={[styles.inboxChipText, selected && styles.inboxChipTextActive]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {chatFilter !== 'completed' && liveBookings.length > 0 ? (
                  liveBookings.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.liveCarousel}
                      style={styles.liveCarouselWrap}>
                      {liveBookings.map((b) => (
                        <WorkerHappeningCard
                          key={b.id}
                          booking={b}
                          isCarousel
                          cardWidth={Math.min(316, windowWidth - 64)}
                          eyebrowLabel={t('happeningNow')}
                          statusLabel={t(bookingStatusLabel[b.status])}
                          hintLabel={t('chatTapForOverview')}
                          onPress={() => setSelectedLiveBooking(b)}
                        />
                      ))}
                    </ScrollView>
                  ) : (
                    <WorkerHappeningCard
                      booking={liveBookings[0]}
                      isCarousel={false}
                      cardWidth={windowWidth - Spacing.xl * 2}
                      eyebrowLabel={t('happeningNow')}
                      statusLabel={t(bookingStatusLabel[liveBookings[0].status])}
                      hintLabel={t('chatTapForOverview')}
                      onPress={() => setSelectedLiveBooking(liveBookings[0])}
                    />
                  )
                ) : null}
              </View>
            ) : null}

            {/* Open Gigs Feed with Normal-UI Search + Black Filter Circle + My Trade Filter + Enlargeable Priority Cards */}
            {jobsTabs && jobsTab === 'gigs' ? (
              <View style={styles.gigsSection}>
                {/* Explore-style Search Pill + Embedded Black Filter Button */}
                <View style={styles.gigSearchBar}>
                  <Search size={17} color={Colors.textSecondary} strokeWidth={2} />
                  <TextInput
                    value={gigSearch}
                    onChangeText={setGigSearch}
                    placeholder={t('gigSearchPlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    returnKeyType="search"
                    style={styles.searchInput}
                  />
                  {gigSearch ? (
                    <Pressable onPress={() => setGigSearch('')} hitSlop={8}>
                      <X size={16} color={Colors.textMuted} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('gigFilterModalTitle')}
                    onPress={openFiltersSheet}
                    style={styles.filterCircleBtn}>
                    <SlidersHorizontal size={15} color={Colors.textInverse} strokeWidth={2.2} />
                    {activeFilterCount > 0 ? (
                      <View style={styles.filterCountBadge}>
                        <Text style={styles.filterCountText}>{activeFilterCount}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                </View>

                {/* Quick Filter Chips: My Trade + Urgent & Emergency + Category Pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.gigFilterRow}>
                  {workerCategorySlugs.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        hapticSelect();
                        setMyTradeOnly((v) => !v);
                      }}
                      style={[styles.quickChip, myTradeOnly && styles.quickChipBlueActive]}>
                      <Briefcase
                        size={13}
                        color={myTradeOnly ? Colors.primary : Colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.quickChipText,
                          myTradeOnly && styles.quickChipTextBlueActive,
                        ]}>
                        {t('gigFilterMyTrade')}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      hapticSelect();
                      setUrgencyFilter((prev) => (prev === 'urgent_plus' ? 'all' : 'urgent_plus'));
                    }}
                    style={[
                      styles.quickChip,
                      urgencyFilter === 'urgent_plus' && styles.quickChipUrgentActive,
                    ]}>
                    <Flame
                      size={13}
                      color={urgencyFilter === 'urgent_plus' ? Colors.danger : Colors.amber}
                    />
                    <Text
                      style={[
                        styles.quickChipText,
                        urgencyFilter === 'urgent_plus' && styles.quickChipTextUrgentActive,
                      ]}>
                      {t('gigFilterUrgent')}
                    </Text>
                  </Pressable>

                  {gigCategories.map((cat) => {
                    const active = gigCategoryFilter === cat.slug;
                    return (
                      <Pressable
                        key={cat.slug}
                        onPress={() => {
                          hapticSelect();
                          setGigCategoryFilter(cat.slug);
                        }}
                        style={[styles.filterPill, active && styles.filterPillActive]}>
                        <Text
                          style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Text style={styles.sectionHeaderTitle}>{t('workerOpenGigsTab')}</Text>
                    <View style={styles.radiusBadgePill}>
                      <MapPin size={11} color={Colors.primary} />
                      <Text style={styles.radiusBadgeText}>15 km</Text>
                    </View>
                  </View>
                  <View style={styles.sectionHeaderRight}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Refresh gigs"
                      disabled={refreshingGigs}
                      onPress={() => void handleRefreshGigs()}
                      style={({ pressed }) => [
                        styles.refreshGigsBtn,
                        pressed && { opacity: 0.75 },
                      ]}
                      hitSlop={6}>
                      {refreshingGigs ? (
                        <ActivityIndicator size="small" color={Colors.primary} />
                      ) : (
                        <RefreshCw size={15} color={Colors.primary} strokeWidth={2.2} />
                      )}
                    </Pressable>
                    <View style={styles.sectionCountPill}>
                      <Text style={styles.sectionCountText}>{filteredGigs.length}</Text>
                    </View>
                  </View>
                </View>

                {filteredGigs.length === 0 ? (
                  <View style={styles.emptyGigsBox}>
                    <View style={styles.emptyGigsIconCircle}>
                      <Sparkles size={22} color={Colors.primaryBright} />
                    </View>
                    <Text style={styles.emptyGigsTitle}>{t('gigNoMatchEmpty')}</Text>
                    <View style={styles.emptyGigsActions}>
                      <Button
                        label={t('retry')}
                        variant="outline"
                        fullWidth={false}
                        loading={refreshingGigs}
                        onPress={() => void handleRefreshGigs()}
                        leftIcon={<RefreshCw size={15} color={Colors.primary} />}
                      />
                      {activeFilterCount > 0 || gigSearch.trim().length > 0 ? (
                        <Button
                          label={t('gigResetFiltersBtn')}
                          fullWidth={false}
                          onPress={resetFiltersSheet}
                        />
                      ) : null}
                    </View>
                  </View>
                ) : (
                  <View style={styles.gigsCardsStack}>
                    {filteredGigs.map((gig) => {
                      const isEmergency = gig.urgency === 'emergency';
                      const isUrgent = gig.urgency === 'urgent';
                      const matchedTrade = workerCategorySlugs.includes(gig.categorySlug);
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
                            styles.gigCardFlat,
                            isEmergency && styles.gigCardEmergency,
                            isUrgent && styles.gigCardUrgent,
                            pressed && { opacity: 0.94 },
                          ]}>
                          <View style={styles.gigCardTop}>
                            <View style={styles.gigBadgeCluster}>
                              <View style={styles.gigCategoryPill}>
                                <Tag size={11} color={Colors.primary} />
                                <Text numberOfLines={1} style={styles.gigCategoryText}>
                                  {getCategoryLabel(gig.categorySlug, gig.categoryName, language)}
                                </Text>
                              </View>
                              {isEmergency ? (
                                <View style={styles.gigEmergencyPill}>
                                  <Zap size={11} color={Colors.danger} fill={Colors.danger} />
                                  <Text numberOfLines={1} style={styles.gigEmergencyText}>
                                    {t('priorityEmergency')} · +{formatLkr(gig.priorityBoostLkr)}
                                  </Text>
                                </View>
                              ) : isUrgent ? (
                                <View style={styles.gigUrgentPill}>
                                  <Flame size={11} color={Colors.amber} />
                                  <Text numberOfLines={1} style={styles.gigUrgentText}>
                                    {t('priorityUrgent')} · +{formatLkr(gig.priorityBoostLkr)}
                                  </Text>
                                </View>
                              ) : null}
                              {matchedTrade ? (
                                <View style={styles.matchedTradeChip}>
                                  <Text numberOfLines={1} style={styles.matchedTradeText}>
                                    {t('gigFilterMyTrade')}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text numberOfLines={1} style={styles.gigPostedAgo}>
                              {gig.postedAgoLabel}
                            </Text>
                          </View>

                          <Text numberOfLines={2} style={styles.gigTitleText}>{gig.title}</Text>
                          <Text numberOfLines={2} style={styles.gigDescText}>
                            {gig.description}
                          </Text>

                          {gig.photoUrls.length > 0 ? (
                            <View style={styles.gigPhotoRow}>
                              {gig.photoUrls.slice(0, 3).map((uri, i) => (
                                <Image
                                  key={`${uri}-${i}`}
                                  source={{ uri }}
                                  style={styles.gigThumbImg}
                                  contentFit="cover"
                                  cachePolicy="memory-disk"
                                />
                              ))}
                            </View>
                          ) : null}

                          <View style={styles.gigMetaInlineRow}>
                            <View style={styles.gigMetaInlineItem}>
                              <MapPin size={13} color={Colors.primary} />
                              <Text numberOfLines={1} style={styles.gigMetaInlineText}>
                                {gig.area} · {gig.distanceKm.toFixed(1)} km
                              </Text>
                            </View>
                            <View style={styles.gigMetaInlineItem}>
                              <CalendarClock size={13} color={Colors.textSecondary} />
                              <Text numberOfLines={1} style={styles.gigMetaInlineText}>
                                {gig.timelineLabel}
                              </Text>
                            </View>
                            <View style={styles.gigMetaInlineItem}>
                              <ContactIcon
                                size={13}
                                color={
                                  gig.contactPreference === 'whatsapp' ? Colors.success : Colors.primary
                                }
                              />
                              <Text numberOfLines={1} style={styles.gigMetaInlineText}>
                                {t(contactPreferenceLabelKey(gig.contactPreference))}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.gigBottomStrip}>
                            <View style={styles.gigBudgetCol}>
                              <Text numberOfLines={1} style={styles.gigBudgetEyebrow}>
                                {t('gigBudgetRange')}
                              </Text>
                              <Text numberOfLines={1} style={styles.gigBudgetAmount}>
                                {formatLkr(gig.budgetMinLkr)} – {formatLkr(gig.budgetMaxLkr)}
                              </Text>
                            </View>

                            {sentQuoteLkr ? (
                              <View style={styles.gigSentBadgeBtn}>
                                <CheckCircle2 size={14} color={Colors.success} style={styles.etaIcon} />
                                <Text numberOfLines={1} style={styles.gigSentBadgeText}>
                                  {t('gigOfferAlreadySentBadge')} · {formatLkr(sentQuoteLkr)}
                                </Text>
                              </View>
                            ) : (
                              <View style={styles.gigActionBtn}>
                                <Text numberOfLines={1} style={styles.gigActionBtnText}>
                                  {t('gigViewAndOfferBtn')}
                                </Text>
                              </View>
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {/* Accepted / Ongoing Gigs Section */}
                <View style={styles.acceptedSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeaderTitle}>
                      {t('workerAcceptedTab')} / {t('activeTab')}
                    </Text>
                    <View style={[styles.sectionCountPill, styles.sectionCountPillSuccess]}>
                      <Text style={[styles.sectionCountText, styles.sectionCountTextSuccess]}>
                        {acceptedOngoingGigs.length}
                      </Text>
                    </View>
                  </View>

                  {acceptedOngoingGigs.length === 0 ? (
                    <View style={styles.emptyAcceptedBox}>
                      <CheckCircle2 size={20} color={Colors.textMuted} />
                      <Text style={styles.emptyAcceptedText}>{t('workerAcceptedEmpty')}</Text>
                    </View>
                  ) : (
                    <View style={styles.gigsCardsStack}>
                      {acceptedOngoingGigs.map((item) => {
                        const isOngoing = item.status === 'in_progress';
                        return (
                          <Pressable
                            key={item.id}
                            accessibilityRole="button"
                            onPress={() => {
                              hapticLight();
                              setSelectedGig(item.gig);
                            }}
                            style={({ pressed }) => [
                              styles.gigCardFlat,
                              pressed && { opacity: 0.94 },
                            ]}>
                            <View style={styles.gigCardTop}>
                              <View style={styles.gigBadgeCluster}>
                                <View style={styles.gigCategoryPill}>
                                  <Tag size={11} color={Colors.primary} />
                                  <Text numberOfLines={1} style={styles.gigCategoryText}>
                                    {getCategoryLabel(
                                      item.gig.categorySlug,
                                      item.gig.categoryName,
                                      language
                                    )}
                                  </Text>
                                </View>
                                <View
                                  style={[
                                    styles.acceptedStatusPill,
                                    isOngoing && styles.ongoingStatusPill,
                                  ]}>
                                  <CheckCircle2
                                    size={11}
                                    color={isOngoing ? Colors.primary : Colors.success}
                                  />
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.acceptedStatusText,
                                      isOngoing && styles.ongoingStatusText,
                                    ]}>
                                    {isOngoing ? t('inProgress') : t('acceptedUpper')}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            <Text numberOfLines={2} style={styles.gigTitleText}>
                              {item.gig.title}
                            </Text>

                            <View style={styles.gigMetaInlineRow}>
                              <View style={styles.gigMetaInlineItem}>
                                <MapPin size={13} color={Colors.primary} />
                                <Text numberOfLines={1} style={styles.gigMetaInlineText}>
                                  {item.gig.area}
                                </Text>
                              </View>
                              <View style={styles.gigMetaInlineItem}>
                                <CalendarClock size={13} color={Colors.textSecondary} />
                                <Text numberOfLines={1} style={styles.gigMetaInlineText}>
                                  {item.scheduleLabel}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.gigBottomStrip}>
                              <View style={styles.gigBudgetCol}>
                                <Text numberOfLines={1} style={styles.gigBudgetEyebrow}>
                                  {t('gigBudgetRange')}
                                </Text>
                                <Text numberOfLines={1} style={styles.gigBudgetAmount}>
                                  {formatLkr(item.quotedLkr)}
                                </Text>
                              </View>
                              <View style={styles.acceptedActionPill}>
                                <Text numberOfLines={1} style={styles.acceptedActionText}>
                                  {t('directRequestDetails')}
                                </Text>
                                <ChevronRight size={14} color={Colors.primary} />
                              </View>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <DirectBookingList
                list={activeList}
                workerId={worker.id}
                chat={chat}
                bookingCards={Boolean(bookingTabs || jobsTabs)}
                search={search}
                showEmpty
              />
            )}
          </>
        ) : null}
      </ScrollView>

      {/* Enlarged Gig Detail + Send Offer Modal */}
      <GigDetailModal
        gig={selectedGig}
        visible={Boolean(selectedGig)}
        onClose={() => setSelectedGig(null)}
        workerView
        workerId={worker?.id ?? 'worker-local'}
        workerName={worker?.full_name || t('baasMember')}
        workerAvatar={null}
        workerCategory={workerPrimaryCategoryName}
      />

      {/* Explore-Style Filter BottomSheet for Open Gigs */}
      <BottomSheetModal
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        maxHeight="84%">
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t('gigFilterModalTitle')}</Text>
          <Pressable onPress={() => setFilterSheetOpen(false)} style={styles.sheetCloseBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.filterSheetBody} showsVerticalScrollIndicator={false}>
          <View style={styles.filterSection}>
            <Text style={styles.filterSectionTitle}>{t('gigSortByLabel')}</Text>
            <View style={styles.filterWrapRow}>
              {(
                [
                  { key: 'priority', label: t('gigSortPriority') },
                  { key: 'budget_high', label: t('gigSortBudget') },
                  { key: 'nearest', label: t('gigSortNearest') },
                ] as const
              ).map((opt) => {
                const active = draftSortBy === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => {
                      hapticSelect();
                      setDraftSortBy(opt.key);
                    }}
                    style={[styles.filterPill, active && styles.filterPillActive]}>
                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.filterSection}>
            <Text style={styles.filterSectionTitle}>{t('gigUrgencyLabel')}</Text>
            <View style={styles.filterWrapRow}>
              {(
                [
                  { key: 'all', label: t('chatsAllFilter') },
                  { key: 'urgent_plus', label: t('gigFilterUrgent') },
                  { key: 'emergency', label: t('priorityEmergency') },
                  { key: 'urgent', label: t('priorityUrgent') },
                  { key: 'normal', label: t('priorityStandard') },
                ] as const
              ).map((opt) => {
                const active = draftUrgency === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => {
                      hapticSelect();
                      setDraftUrgency(opt.key);
                    }}
                    style={[styles.filterPill, active && styles.filterPillActive]}>
                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {workerCategorySlugs.length > 0 ? (
            <Pressable
              onPress={() => {
                hapticSelect();
                setDraftMyTradeOnly((v) => !v);
              }}
              style={[styles.myTradeRow, draftMyTradeOnly && styles.myTradeRowActive]}>
              <Briefcase size={16} color={draftMyTradeOnly ? Colors.primary : Colors.textSecondary} />
              <Text style={styles.myTradeRowText}>{t('gigFilterMyTrade')}</Text>
              {draftMyTradeOnly ? <Check size={16} color={Colors.primary} strokeWidth={2.5} /> : null}
            </Pressable>
          ) : null}

          <View style={styles.filterSection}>
            <Text style={styles.filterSectionTitle}>{t('categories')}</Text>
            <View style={styles.filterWrapRow}>
              {gigCategories.map((cat) => {
                const active = draftCategory === cat.slug;
                return (
                  <Pressable
                    key={cat.slug}
                    onPress={() => {
                      hapticSelect();
                      setDraftCategory(cat.slug);
                    }}
                    style={[styles.filterPill, active && styles.filterPillActive]}>
                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.filterSheetFooter}>
            <Button
              label={t('gigResetFiltersBtn')}
              variant="outline"
              onPress={resetFiltersSheet}
              style={{ flex: 1 }}
            />
            <Button
              label={t('gigApplyFiltersBtn')}
              onPress={applyFiltersSheet}
              style={{ flex: 1.5 }}
            />
          </View>
        </ScrollView>
      </BottomSheetModal>

      {/* Worker Chats Live Job Quick Overview Sheet */}
      <BottomSheetModal
        visible={Boolean(selectedLiveBooking)}
        onClose={() => setSelectedLiveBooking(null)}>
        <View style={styles.sheetHeader}>
          <View style={styles.liveSheetTitleRow}>
            <View style={styles.liveDotLg} />
            <Text style={styles.sheetTitle}>{t('workerLiveJobBadge')}</Text>
          </View>
          <Pressable onPress={() => setSelectedLiveBooking(null)} style={styles.sheetCloseBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        {selectedLiveBooking ? (
          <View style={styles.liveSheetBody}>
            <Text style={styles.liveSheetJobTitle}>{selectedLiveBooking.title}</Text>
            <Text style={styles.liveSheetSub}>{selectedLiveBooking.issue_description}</Text>

            <View style={styles.liveSheetChips}>
              <View style={bookingCardStyles.metaChip}>
                <MapPin size={12} color={Colors.primary} />
                <Text style={bookingCardStyles.metaChipText}>{selectedLiveBooking.area}</Text>
              </View>
              <View style={bookingCardStyles.metaChip}>
                <Clock size={12} color={Colors.success} />
                <Text style={bookingCardStyles.metaChipText}>
                  {t(bookingStatusLabel[selectedLiveBooking.status])}
                </Text>
              </View>
            </View>

            <View style={styles.liveSheetActions}>
              <Pressable
                onPress={() => {
                  const jobId = selectedLiveBooking.id;
                  setSelectedLiveBooking(null);
                  router.push({ pathname: '/booking-detail', params: { requestId: jobId } });
                }}
                style={styles.liveOutlineBtn}>
                <ExternalLink size={15} color={Colors.primary} />
                <Text style={styles.liveOutlineText}>{t('directRequestDetails')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const jobId = selectedLiveBooking.id;
                  setSelectedLiveBooking(null);
                  router.push({ pathname: '/chat/[id]', params: { id: jobId, direct: '1' } });
                }}
                style={styles.livePrimaryBtn}>
                <MessageSquare size={15} color={Colors.textInverse} />
                <Text style={styles.livePrimaryText}>{t('openChat')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </BottomSheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  bannerStack: {
    gap: Spacing.sm,
  },
  tabsStack: {
    gap: Spacing.md,
  },
  subBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  subFilterChipsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexShrink: 1,
  },
  subBarHint: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  declinedTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.borderError,
    backgroundColor: Colors.dangerBg,
  },
  declinedTogglePillActive: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  declinedToggleText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.danger,
  },
  declinedToggleTextActive: {
    color: Colors.textInverse,
  },
  subFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  filterPillActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  filterPillText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  filterPillTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
  },
  chatToolbar: {
    gap: Spacing.md,
  },
  inboxChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
  },
  inboxChipActive: {
    backgroundColor: Colors.primary,
  },
  inboxChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  inboxChipTextActive: {
    color: Colors.textInverse,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  liveCarouselWrap: {
    marginHorizontal: -Spacing.xl,
  },
  liveCarousel: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  liveCard: {
    borderRadius: Radii.cardLg,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  liveHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: Colors.surfaceTint,
    borderBottomWidth: 1,
    borderBottomColor: Colors.accentBorder,
  },
  liveEyebrowRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveBeaconSlot: {
    width: 14,
    height: 14,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveBeaconRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.success,
  },
  liveBeaconCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveEyebrow: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: Colors.primary,
  },
  inProgressPill: {
    flexShrink: 0,
    maxWidth: '48%',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  inProgressText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textInverse,
  },
  liveCardBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  liveWorkerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  liveAvatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  liveAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  liveAvatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.primary,
  },
  liveAvatar: {
    ...StyleSheet.absoluteFillObject,
  },
  liveOnlineBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: Colors.success,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  liveWorkerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  liveName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  liveWorkerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  liveRole: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  liveVerifiedIcon: {
    flexShrink: 0,
  },
  livePriceBadge: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  livePriceText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.primary,
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  etaIcon: {
    flexShrink: 0,
  },
  etaText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  liveOverviewHint: {
    flexShrink: 0,
    maxWidth: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  liveOverviewHintText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  gigsSection: {
    gap: Spacing.md,
  },
  gigSearchBar: {
    height: 50,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: 5,
    gap: Spacing.sm,
  },
  filterCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterCountBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterCountText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 9.5,
    color: Colors.textInverse,
  },
  gigFilterRow: {
    gap: Spacing.xs,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  quickChipBlueActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  quickChipUrgentActive: {
    borderColor: Colors.borderError,
    backgroundColor: Colors.dangerBg,
  },
  quickChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  quickChipTextBlueActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  quickChipTextUrgentActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.danger,
  },
  emptyGigsBox: {
    padding: Spacing.xxl,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyGigsTitle: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  gigsCardsStack: {
    gap: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  sectionHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  refreshGigsBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGigsIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGigsActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sectionHeaderTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  radiusBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  radiusBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  sectionCountPill: {
    minWidth: 26,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCountPillSuccess: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  sectionCountText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.primary,
  },
  sectionCountTextSuccess: {
    color: Colors.success,
  },
  acceptedSection: {
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  emptyAcceptedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyAcceptedText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  acceptedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  ongoingStatusPill: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  acceptedStatusText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.success,
  },
  ongoingStatusText: {
    color: Colors.primary,
  },
  acceptedActionPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  acceptedActionText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  gigCardFlat: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    gap: Spacing.md,
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  gigCardEmergency: {
    borderColor: Colors.borderError,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.danger,
  },
  gigCardUrgent: {
    borderColor: Colors.warningBorder,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.amber,
  },
  gigCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  gigTitleText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  gigDescText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  gigMetaInlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 6,
    columnGap: 14,
  },
  gigMetaInlineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  gigMetaInlineText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  gigBudgetCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  gigBadgeCluster: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  gigCategoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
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
  gigEmergencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.dangerBg,
  },
  gigEmergencyText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.danger,
  },
  gigUrgentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  gigUrgentText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.amber,
  },
  matchedTradeChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  matchedTradeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.success,
  },
  gigPostedAgo: {
    flexShrink: 0,
    paddingTop: 3,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  gigPhotoRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: 2,
  },
  gigThumbImg: {
    width: 68,
    height: 54,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  gigBottomStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceMuted,
  },
  gigBudgetEyebrow: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  gigBudgetAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.success,
  },
  gigActionBtn: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
  },
  gigActionBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
  },
  gigSentBadgeBtn: {
    flexShrink: 0,
    maxWidth: '58%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  gigSentBadgeText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.success,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSheetBody: {
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  filterSection: {
    gap: Spacing.sm,
  },
  filterSectionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  filterWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  myTradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  myTradeRowActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  myTradeRowText: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  filterSheetFooter: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  liveSheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDotLg: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.success,
  },
  liveSheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  liveSheetJobTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  liveSheetSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  liveSheetChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  liveSheetActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  liveOutlineBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  liveOutlineText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  livePrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  livePrimaryText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.textInverse,
  },
});
