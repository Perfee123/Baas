import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  ArrowRight,
  Bell,
  Briefcase,
  ChevronDown,
  Droplets,
  MapPin,
  PaintBucket,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Ticket,
  Wind,
  Zap,
} from 'lucide-react-native';
import { LocationSheet } from '@/components/home/LocationSheet';
import { NotificationsSheet } from '@/components/home/NotificationsSheet';
import { BookingStageTracker } from '@/components/marketplace/BookingStageTracker';
import { CategorySvgIcon } from '@/components/marketplace/CategorySvgIcon';
import { WorkerCard } from '@/components/marketplace/WorkerCard';
import { HomeSkeleton } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSelect } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';

const PROMO_ITEMS = [
  {
    id: 'promo-1',
    badgeKey: 'promoHome1Badge' as const,
    titleKey: 'promoHome1Title' as const,
    code: 'CLEAN30',
    category: 'plumber',
    image: 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=700',
  },
  {
    id: 'promo-2',
    badgeKey: 'promoHome2Badge' as const,
    titleKey: 'promoHome2Title' as const,
    code: 'COOL500',
    category: 'ac-technician',
    image: 'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=700',
  },
  {
    id: 'promo-3',
    badgeKey: 'promoHome3Badge' as const,
    titleKey: 'promoHome3Title' as const,
    code: 'SAFEPRO',
    category: 'electrician',
    image: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=700',
  },
];

const QUICK_TASKS = [
  {
    id: 'task-leak',
    titleKey: 'popularPlumbing' as const,
    category: 'plumber',
    fromLkr: 1800,
    Icon: Droplets,
    tint: '#EFF6FF',
    color: '#2563EB',
  },
  {
    id: 'task-wiring',
    titleKey: 'popularElectrical' as const,
    category: 'electrician',
    fromLkr: 2000,
    Icon: Zap,
    tint: '#FFFBEB',
    color: '#D97706',
  },
  {
    id: 'task-ac',
    titleKey: 'popularAc' as const,
    category: 'ac-technician',
    fromLkr: 2500,
    Icon: Wind,
    tint: '#F0FDFA',
    color: '#0F766E',
  },
  {
    id: 'task-paint',
    titleKey: 'popularPainter' as const,
    category: 'painter',
    fromLkr: 2200,
    Icon: PaintBucket,
    tint: '#F5F3FF',
    color: '#6D28D9',
  },
] as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { language, t } = useLanguage();
  const searchBarScale = useSharedValue(1);
  const searchBarAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: searchBarScale.value }],
  }));
  const {
    categories,
    workers,
    marketplaceLoading,
    marketplaceError,
    refreshMarketplace,
    activeAddress,
    unreadNotificationCount,
    recentWorkers,
    jobs,
    threads,
  } = useAppState();

  const [refreshing, setRefreshing] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const openWorkerProfile = (workerId: string) => {
    router.push({ pathname: '/worker/[id]', params: { id: workerId } });
  };

  const activeTrackingJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          j.bookingType === 'direct' &&
          (j.status === 'in_progress' || j.status === 'accepted' || j.status === 'pending_approval')
      ) ?? null,
    [jobs]
  );

  const activeTrackingThread = useMemo(() => {
    if (!activeTrackingJob) return undefined;
    return threads.find(
      (tr) => tr.jobId === activeTrackingJob.id || tr.workerId === activeTrackingJob.workerId
    );
  }, [activeTrackingJob, threads]);

  const homeCategoryTiles = useMemo(() => {
    const findBySlug = (slug: string) => categories.find((c) => c.slug === slug);
    const ordered = [
      findBySlug('electrician'),
      findBySlug('plumber'),
      findBySlug('carpenter') ??
        findBySlug('ac-technician') ??
        categories.find((c) => c.slug !== 'electrician' && c.slug !== 'plumber'),
    ].filter((c): c is NonNullable<typeof c> => Boolean(c));
    return ordered.slice(0, 3);
  }, [categories]);

  const handleRefresh = async () => {
    hapticLight();
    setRefreshing(true);
    await refreshMarketplace();
    setRefreshing(false);
  };

  const openBrowse = (params?: {
    category?: string;
    preset?: string;
    focusSearch?: string;
    openFilters?: string;
  }) => {
    hapticSelect();
    router.navigate({
      pathname: '/(tabs)/explore',
      params: {
        ...(params ?? {}),
        ts: String(Date.now()),
      },
    });
  };

  const workerCountBySlug = useMemo(() => {
    const map = new Map<string, number>();
    workers.forEach((w) => {
      const slug = w.category?.slug;
      if (slug) map.set(slug, (map.get(slug) ?? 0) + 1);
    });
    return map;
  }, [workers]);

  // Strictly 3 top-rated pros on Home
  const topRatedWorkers = useMemo(() => workers.slice(0, 3), [workers]);

  const userInitial = (profile?.fullName?.trim()?.[0] ?? 'B').toUpperCase();

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 108 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={Colors.primaryBright}
          />
        }>
        {/* 1. Location Header + Bell & Profile Avatar */}
        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              hapticLight();
              setLocationSheetOpen(true);
            }}
            style={styles.locationBlock}>
            <View style={styles.locationPinCircle}>
              <MapPin size={18} color={Colors.textInverse} strokeWidth={2.2} />
            </View>
            <View style={styles.locationTextWrap}>
              <View style={styles.locationEyebrowRow}>
                <Text style={styles.locationEyebrow}>{t('yourLocationHeader')}</Text>
                <ChevronDown size={13} color={Colors.textSecondary} strokeWidth={2.2} />
              </View>
              <Text numberOfLines={1} style={styles.locationAreaTitle}>
                {activeAddress.label}
              </Text>
              <Text numberOfLines={1} style={styles.locationStreetSub}>
                {activeAddress.line}
              </Text>
            </View>
          </Pressable>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                hapticLight();
                setNotificationsOpen(true);
              }}
              style={styles.iconCircleBtn}
              accessibilityLabel={t('notificationsLabel')}>
              <Bell size={18} color={Colors.textPrimary} strokeWidth={2} />
              {unreadNotificationCount > 0 ? <View style={styles.bellDot} /> : null}
            </Pressable>

            <Pressable
              onPress={() => {
                hapticLight();
                router.push('/(tabs)/profile');
              }}
              style={styles.profileChipBtn}
              accessibilityLabel={t('tabProfile')}>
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

        {/* 2. Crisp Headline */}
        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>{t('findAPro')}</Text>
        </View>

        {/* 3. Pill Search Bar with Embedded Filter Circle */}
        <AnimatedPressable
          onPressIn={() => {
            searchBarScale.value = withTiming(0.982, { duration: 70 });
          }}
          onPressOut={() => {
            searchBarScale.value = withTiming(1, { duration: 100 });
          }}
          onPress={() => openBrowse({ focusSearch: '1' })}
          style={[styles.searchPill, searchBarAnimStyle]}>
          <Search size={18} color={Colors.textSecondary} strokeWidth={2} />
          <Text numberOfLines={1} style={styles.searchPlaceholder}>
            {t('searchPlaceholder')}
          </Text>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              openBrowse({ openFilters: '1' });
            }}
            hitSlop={6}
            style={styles.searchFilterCircle}>
            <SlidersHorizontal size={15} color={Colors.textInverse} strokeWidth={2.2} />
          </Pressable>
        </AnimatedPressable>

        {/* 4. Quick Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickChipsRow}>
          <Pressable
            onPress={() => openBrowse({ preset: 'available' })}
            style={styles.quickChipBlue}>
            <Zap size={13} color={Colors.primaryBright} fill={Colors.primaryBright} />
            <Text style={styles.quickChipBlueText}>{t('availableNow')}</Text>
          </Pressable>

          <Pressable
            onPress={() => openBrowse({ preset: 'nearby' })}
            style={styles.quickChip}>
            <MapPin size={13} color={Colors.textSecondary} />
            <Text style={styles.quickChipText}>{t('within5Km')}</Text>
          </Pressable>

          <Pressable
            onPress={() => openBrowse({ preset: 'top_rated' })}
            style={styles.quickChip}>
            <Star size={13} color={Colors.amber} fill={Colors.amber} />
            <Text style={styles.quickChipText}>{t('rated48Plus')}</Text>
          </Pressable>
        </ScrollView>

        {marketplaceError ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={marketplaceError} tone="error" />
            <Pressable
              onPress={() => {
                hapticLight();
                void refreshMarketplace();
              }}
              style={styles.retryPill}>
              <Text style={styles.retryPillText}>{t('retryLoadingPros')}</Text>
            </Pressable>
          </View>
        ) : null}

        {marketplaceLoading && categories.length === 0 ? (
          <HomeSkeleton />
        ) : (
          <>
            {/* 5. Post a Gig Vivid Cobalt/Blue Banner */}
            <Pressable
              onPress={() => {
                hapticLight();
                router.push('/post-gig');
              }}
              style={({ pressed }) => [styles.postGigBanner, pressed && { opacity: 0.94 }]}>
              <Svg
                width="100%"
                height="100%"
                viewBox="0 0 340 96"
                preserveAspectRatio="none"
                style={StyleSheet.absoluteFill}
                pointerEvents="none">
                <Defs>
                  <LinearGradient id="gigGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor="#1D4ED8" />
                    <Stop offset="100%" stopColor="#2563EB" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="340" height="96" fill="url(#gigGrad)" />
                <Circle cx="285" cy="18" r="56" fill="rgba(255,255,255,0.09)" />
                <Circle cx="315" cy="78" r="42" fill="rgba(255,255,255,0.08)" />
              </Svg>

              <View style={styles.gigBannerIcon}>
                <Briefcase size={20} color={Colors.primaryBright} strokeWidth={2.2} />
              </View>

              <View style={styles.gigBannerCopy}>
                <Text style={styles.gigBannerTitle}>{t('postAGig')}</Text>
                <Text numberOfLines={1} style={styles.gigBannerSub}>
                  {t('gigHeroTitle')}
                </Text>
              </View>

              <View style={styles.gigNewPill}>
                <Text style={styles.gigNewPillText}>{t('newBadge')}</Text>
                <ArrowRight size={13} color={Colors.primary} strokeWidth={2.4} />
              </View>
            </Pressable>

            {/* 6. Categories — Strictly 4 Clean Items */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('categories')}</Text>
              <Pressable onPress={() => openBrowse()} hitSlop={8}>
                <Text style={styles.sectionAction}>{t('seeAll')}</Text>
              </Pressable>
            </View>

            <View style={styles.catGrid}>
              {homeCategoryTiles.map((cat) => {
                const count = workerCountBySlug.get(cat.slug) ?? 12;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => openBrowse({ category: cat.slug })}
                    style={({ pressed }) => [
                      styles.catCard,
                      pressed && styles.catCardPressed,
                    ]}>
                    <View style={styles.catIconWrap}>
                      <CategorySvgIcon slug={cat.slug} size={30} />
                    </View>
                    <Text numberOfLines={2} style={styles.catName}>
                      {getCategoryLabel(cat.slug, cat.name, language)}
                    </Text>
                    <Text style={styles.catCount}>
                      {count * 24} {t('prosCount')}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => openBrowse()}
                style={({ pressed }) => [
                  styles.catCard,
                  pressed && styles.catCardPressed,
                ]}>
                <View style={styles.catIconWrap}>
                  <CategorySvgIcon slug="all" size={30} />
                </View>
                <Text numberOfLines={2} style={styles.catName}>
                  {t('allServices')}
                </Text>
                <Text style={styles.catCount}>
                  {workers.length}+ {t('prosCount')}
                </Text>
              </Pressable>
            </View>

            {/* Redesigned Active Booking Tracker (Confirmed -> On the way -> In progress -> Done) */}
            {activeTrackingJob ? (
              <View style={styles.trackerSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{t('activeBookingTracker')}</Text>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      router.push('/(tabs)/bookings');
                    }}
                    hitSlop={8}>
                    <Text style={styles.sectionAction}>{t('trackJob')}</Text>
                  </Pressable>
                </View>

                <BookingStageTracker
                  job={activeTrackingJob}
                  thread={activeTrackingThread}
                  showJobTitle
                  onPressCard={() => router.push('/(tabs)/bookings')}
                  onPressChat={
                    activeTrackingThread
                      ? () =>
                          router.push({
                            pathname: '/chat/[id]',
                            params: { id: activeTrackingThread.id },
                          })
                      : undefined
                  }
                />
              </View>
            ) : null}

            {/* 7. Cleaner Promotions Horizontal Slider */}
            <View style={styles.promoSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.promoHeaderLeft}>
                  <View style={styles.promoIconBadge}>
                    <Ticket size={14} color={Colors.textInverse} strokeWidth={2.2} />
                  </View>
                  <Text style={styles.sectionTitle}>{t('featuredPromos')}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/promo/[id]', params: { id: 'promo-1' } });
                  }}
                  hitSlop={8}>
                  <Text style={styles.sectionAction}>{t('seeAll')}</Text>
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoSlider}>
                {PROMO_ITEMS.map((promo) => (
                  <Pressable
                    key={promo.id}
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/promo/[id]', params: { id: promo.id } });
                    }}
                    style={({ pressed }) => [styles.promoCard, pressed && { opacity: 0.93 }]}>
                    <Image
                      source={{ uri: promo.image }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={80}
                    />
                    <View style={styles.promoScrim} />
                    <View style={styles.promoTopBadge}>
                      <Text style={styles.promoTopBadgeText}>{t(promo.badgeKey)}</Text>
                    </View>
                    <View style={styles.promoBottomCopy}>
                      <Text numberOfLines={1} style={styles.promoCardTitle}>
                        {t(promo.titleKey)}
                      </Text>
                      <View style={styles.promoMetaRow}>
                        <Text style={styles.promoCodePlain}>{promo.code}</Text>
                        <ArrowRight size={14} color="#FFFFFF" strokeWidth={2.2} />
                      </View>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* 8. Recently Contacted (COMPLETELY HIDDEN when zero recent contacts) */}
            {recentWorkers.length > 0 ? (
              <View style={styles.recentSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{t('recentlyContacted')}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.recentSlider}>
                  {recentWorkers.map((worker) => (
                    <Pressable
                      key={worker.id}
                      onPress={() => {
                        hapticLight();
                        openWorkerProfile(worker.id);
                      }}
                      style={styles.recentCard}>
                      <View style={styles.recentTop}>
                        <View style={styles.recentAvatar}>
                          <Text style={styles.recentInitials}>
                            {worker.full_name.slice(0, 2).toUpperCase()}
                          </Text>
                          {worker.avatar_url ? (
                            <Image
                              source={{ uri: worker.avatar_url }}
                              style={StyleSheet.absoluteFillObject}
                              contentFit="cover"
                              cachePolicy="memory-disk"
                              transition={80}
                            />
                          ) : null}
                        </View>
                        <View style={styles.recentRating}>
                          <Star size={11} color={Colors.amber} fill={Colors.amber} />
                          <Text style={styles.recentRatingText}>
                            {Number(worker.rating).toFixed(1)}
                          </Text>
                        </View>
                      </View>
                      <Text numberOfLines={1} style={styles.recentName}>
                        {worker.full_name}
                      </Text>
                      <Text numberOfLines={1} style={styles.recentCat}>
                        {getCategoryLabel(
                          worker.category?.slug,
                          worker.category?.name ?? 'Pro',
                          language
                        )}
                      </Text>
                      <Text style={styles.recentRate}>
                        {formatLkr(Number(worker.hourly_rate_lkr))}
                        {t('perHr')}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* 9. Top Rated Near You (Strictly 3) */}
            <View style={styles.topProsSection}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{t('topRatedNearYou')}</Text>
                <Pressable onPress={() => openBrowse()} hitSlop={8}>
                  <Text style={styles.sectionAction}>{t('seeAll')}</Text>
                </Pressable>
              </View>

              <View style={styles.workersList}>
                {topRatedWorkers.map((worker, idx) => (
                  <WorkerCard
                    key={worker.id}
                    worker={worker}
                    index={idx}
                    onBookPress={(w) => {
                      hapticLight();
                      router.push({ pathname: '/book-service', params: { workerId: w.id } });
                    }}
                    onProfilePress={(w) => openWorkerProfile(w.id)}
                  />
                ))}
              </View>
            </View>

            {/* 10. New Section Below Top Rated: Popular Home Tasks */}
            <View style={styles.tasksSection}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{t('popularHomeTasks')}</Text>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    router.push('/post-gig');
                  }}
                  hitSlop={8}>
                  <Text style={styles.sectionAction}>{t('postAGig')}</Text>
                </Pressable>
              </View>

              <View style={styles.tasksGrid}>
                {QUICK_TASKS.map((task) => {
                  const IconComp = task.Icon;
                  return (
                    <Pressable
                      key={task.id}
                      onPress={() => openBrowse({ category: task.category })}
                      style={({ pressed }) => [
                        styles.taskCard,
                        pressed && { opacity: 0.86 },
                      ]}>
                      <View style={[styles.taskIconBox, { backgroundColor: task.tint }]}>
                        <IconComp size={18} color={task.color} strokeWidth={2.2} />
                      </View>
                      <Text numberOfLines={2} style={styles.taskTitle}>
                        {t(task.titleKey)}
                      </Text>
                      <Text style={styles.taskPrice}>
                        {t('fromLabel')} {formatLkr(task.fromLkr)}
                        {t('perHr')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 11. Baas Guarantee Trust Footer */}
            <View style={styles.guaranteeCard}>
              <View style={styles.guaranteeIcon}>
                <ShieldCheck size={18} color={Colors.primaryBright} strokeWidth={2.2} />
              </View>
              <Text style={styles.guaranteeText}>
                {t('baasGuaranteePrefix')}
                <Text style={styles.guaranteeBold}>{t('baasGuaranteeName')}</Text>
                {t('baasGuaranteeSuffix')}
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      <LocationSheet
        visible={locationSheetOpen}
        onClose={() => setLocationSheetOpen(false)}
      />

      <NotificationsSheet
        visible={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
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
    paddingTop: Spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  locationBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  locationPinCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTextWrap: {
    flex: 1,
  },
  locationEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  locationEyebrow: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textSecondary,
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
  },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.amber,
    borderWidth: 1.5,
    borderColor: Colors.background,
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
    marginBottom: Spacing.md,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 27,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  searchPill: {
    height: 54,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: 7,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textMuted,
  },
  searchFilterCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipsRow: {
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  quickChipBlue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  quickChipBlueText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  retryPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  retryPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  postGigBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: 22,
    padding: Spacing.lg,
    marginBottom: Spacing.xxl,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.primaryBright,
  },
  gigBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gigBannerCopy: {
    flex: 1,
    gap: 2,
  },
  gigBannerTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textInverse,
  },
  gigBannerSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  gigNewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
  },
  gigNewPillText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13,
    color: Colors.primary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  sectionAction: {
    flexShrink: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  catCard: {
    width: '23.5%',
    minHeight: 112,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    position: 'relative',
  },
  catCardPressed: {
    opacity: 0.8,
  },
  catIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  catCount: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 10,
    color: Colors.textMuted,
  },
  trackerSection: {
    marginBottom: Spacing.xxl,
  },
  promoSection: {
    marginBottom: Spacing.xxl,
  },
  promoHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promoIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSlider: {
    gap: Spacing.md,
  },
  promoCard: {
    width: 244,
    height: 144,
    borderRadius: 20,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: Spacing.md,
    position: 'relative',
    backgroundColor: Colors.primary,
  },
  promoScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 19, 36, 0.44)',
  },
  promoTopBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
  },
  promoTopBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  promoBottomCopy: {
    gap: 4,
  },
  promoCardTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textInverse,
  },
  promoMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  promoCodePlain: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.88)',
    letterSpacing: 0.7,
  },
  recentSection: {
    marginBottom: Spacing.xxl,
  },
  recentSlider: {
    gap: Spacing.md,
  },
  recentCard: {
    width: 154,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: 4,
  },
  recentTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  recentAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  recentInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.primary,
  },
  recentRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  recentRatingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.amber,
  },
  recentName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  recentCat: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  recentRate: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
    marginTop: 2,
  },
  topProsSection: {
    marginBottom: Spacing.xxl,
  },
  workersList: {
    gap: Spacing.md,
  },
  tasksSection: {
    marginBottom: Spacing.xl,
  },
  tasksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.md,
  },
  taskCard: {
    width: '48.2%',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    padding: Spacing.md,
    gap: 6,
  },
  taskIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  taskTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
    lineHeight: 18,
    minHeight: 36,
  },
  taskPrice: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  guaranteeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  guaranteeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guaranteeText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  guaranteeBold: {
    fontFamily: Typography.fonts.headingBold,
    color: Colors.textPrimary,
  },
});
