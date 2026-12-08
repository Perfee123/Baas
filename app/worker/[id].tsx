import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Svg, {
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  MapPin,
  MessageSquare,
  Share2,
  Star,
} from 'lucide-react-native';
import { useResolvedWorker } from '@/components/marketplace/WorkerProfileModal';
import { useWorkerHiringAvailability } from '@/components/marketplace/useWorkerHiringAvailability';
import { HomeMap } from '@/components/ui/HomeMap';
import { ProfileSkeleton } from '@/components/ui/Skeleton';
import { getCategoryLabel } from '@/constants/translations';
import { COLOMBO_REGION, Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import { supabase } from '@/lib/supabase';
import { formatLkr } from '@/utils/validation';

interface DisplayReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  dateLabel: string;
}

const EMPTY_REVIEWS: DisplayReview[] = [];

export default function WorkerDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const { language, t } = useLanguage();
  const { worker, isResolving } = useResolvedWorker(id);
  const hiring = useWorkerHiringAvailability(worker?.id);

  const [bannerWidth, setBannerWidth] = useState(screenWidth);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviews, setReviews] = useState<DisplayReview[]>(EMPTY_REVIEWS);

  useEffect(() => {
    setBannerWidth(screenWidth);
  }, [screenWidth]);

  useEffect(() => {
    if (!worker) return;
    let active = true;
    setLoadingReviews(true);

    void (async () => {
      try {
        const { data, error } = await supabase
          .from('worker_directory_reviews')
          .select('id, rating, comment, created_at')
          .eq('worker_id', worker.id)
          .order('created_at', { ascending: false })
          .limit(10);
        if (!active) return;
        if (!error && data && data.length > 0) {
          setReviews(
            data.map((r, i) => ({
              id: r.id,
              author: `${t('directCustomer')} #${i + 1}`,
              rating: r.rating,
              comment: r.comment || t('ratedCompletedFallback'),
              dateLabel: new Date(r.created_at).toLocaleDateString(`${language}-LK`, {
                month: 'short',
                day: 'numeric',
              }),
            }))
          );
        } else {
          setReviews(EMPTY_REVIEWS);
        }
      } catch {
        if (active) setReviews(EMPTY_REVIEWS);
      } finally {
        if (active) setLoadingReviews(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [language, t, worker]);

  if (isResolving) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={{ paddingTop: insets.top + Spacing.xl, paddingHorizontal: Spacing.xl }}>
          <ProfileSkeleton />
        </View>
      </SafeAreaView>
    );
  }

  if (!worker) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>{t('proNotFound')}</Text>
          <Pressable onPress={() => router.back()} style={styles.bookCtaBtn}>
            <Text style={styles.bookCtaText}>{t('backToHome')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const categoryLabel = getCategoryLabel(
    worker.category?.slug,
    worker.category?.name ?? 'Specialist',
    language
  );

  const rawItems = worker.portfolio_items && worker.portfolio_items.length > 0
    ? worker.portfolio_items.filter((item) => Boolean(item?.url))
    : (worker.portfolio_urls ?? []).filter(Boolean).map((url) => ({ url, title: '', description: '' }));
  const previewPortfolio = rawItems.slice(0, 3);
  const visibleReviews = reviews.slice(0, 2);

  const bannerHeight = insets.top + 132;
  const svgW = Math.max(bannerWidth, screenWidth, 320);

  const openPortfolio = (photoIndex?: number) => {
    router.push({
      pathname: '/worker-portfolio',
      params:
        photoIndex !== undefined
          ? { workerId: worker.id, photoIndex: String(photoIndex) }
          : { workerId: worker.id },
    });
  };

  const openReviews = () => {
    router.push({
      pathname: '/worker-reviews',
      params: { workerId: worker.id },
    });
  };

  const handleBook = () => {
    router.push({
      pathname: '/book-service',
      params: { workerId: worker.id },
    });
  };

  const handleChat = () => {
    router.push({ pathname: '/book-service', params: { workerId: worker.id, fromChat: '1' } });
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${worker.full_name} (${categoryLabel}) on බාස් — ${formatLkr(Number(worker.hourly_rate_lkr))}/hr in ${worker.location_area}.`,
      });
    } catch {
      // ignore cancel
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['left', 'right']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 108 }}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        {/* Edge-to-Edge Layered Wave & Gradient Fade Hero Banner */}
        <View
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0) setBannerWidth(w);
          }}
          style={[
            styles.blueBanner,
            { height: bannerHeight, paddingTop: insets.top + Spacing.md },
          ]}>
          <Svg
            width={svgW}
            height={bannerHeight}
            viewBox="0 0 400 180"
            preserveAspectRatio="none"
            style={styles.bannerSvg}
            pointerEvents="none">
            <Defs>
              <LinearGradient id="workerHeroBase" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#1E3A8A" />
                <Stop offset="50%" stopColor="#1D4ED8" />
                <Stop offset="100%" stopColor="#3B82F6" />
              </LinearGradient>
              <LinearGradient id="workerWave1" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="rgba(255, 255, 255, 0.04)" />
                <Stop offset="55%" stopColor="rgba(255, 255, 255, 0.16)" />
                <Stop offset="100%" stopColor="rgba(191, 219, 254, 0.24)" />
              </LinearGradient>
              <LinearGradient id="workerWave2" x1="1" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="rgba(147, 197, 253, 0.20)" />
                <Stop offset="100%" stopColor="rgba(255, 255, 255, 0.02)" />
              </LinearGradient>
              <RadialGradient id="workerGlow" cx="85%" cy="18%" r="55%">
                <Stop offset="0%" stopColor="rgba(191, 219, 254, 0.34)" />
                <Stop offset="100%" stopColor="rgba(37, 99, 235, 0)" />
              </RadialGradient>
            </Defs>

            <Rect x="0" y="0" width="400" height="180" fill="url(#workerHeroBase)" />
            <Rect x="0" y="0" width="400" height="180" fill="url(#workerGlow)" />

            {/* Soft flowing wave layers */}
            <Path
              d="M 0 98 C 82 58, 178 142, 286 92 C 336 68, 372 74, 400 88 L 400 180 L 0 180 Z"
              fill="url(#workerWave1)"
            />
            <Path
              d="M 0 128 C 110 162, 224 92, 400 124 L 400 180 L 0 180 Z"
              fill="url(#workerWave2)"
            />
            <Path
              d="M 0 98 C 82 58, 178 142, 286 92 C 336 68, 372 74, 400 88"
              stroke="rgba(255, 255, 255, 0.24)"
              strokeWidth="1.4"
              fill="none"
            />
          </Svg>

          <View style={styles.bannerTopBar}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              style={styles.bannerIconBtn}
              hitSlop={8}>
              <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <Pressable onPress={() => void handleShare()} style={styles.bannerIconBtn} hitSlop={8}>
              <Share2 size={18} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        {/* Inward-curving white sheet with centered overlapping Avatar */}
        <View style={styles.whiteSheet}>
          <Animated.View entering={FadeIn.duration(200)} style={styles.avatarOverlapWrap}>
            <View style={styles.avatarBox}>
              {worker.avatar_url ? (
                <Image
                  source={{ uri: worker.avatar_url }}
                  style={styles.avatarImg}
                  contentFit="cover"
                  transition={150}
                />
              ) : (
                <Text style={styles.avatarInitials}>
                  {worker.full_name.slice(0, 2).toUpperCase()}
                </Text>
              )}
            </View>
            {hiring.data ? <View style={styles.onlineDot} /> : null}
          </Animated.View>

          {/* Name + Verified + Pills */}
          <View style={styles.identityCenter}>
            <View style={styles.nameRow}>
              <Text style={styles.name}>{worker.full_name}</Text>
              {worker.is_verified ? (
                <BadgeCheck size={20} color={Colors.primaryBright} strokeWidth={2.3} />
              ) : null}
            </View>

            <View style={styles.badgeRow}>
              <View style={styles.catBadge}>
                <Text numberOfLines={1} style={styles.catBadgeText}>
                  {`${t('expertPrefix')}${categoryLabel}`.toUpperCase()}
                </Text>
              </View>
              <View style={styles.ratingBadge}>
                <Star size={12} color={Colors.amber} fill={Colors.amber} />
                <Text style={styles.ratingText}>{Number(worker.rating).toFixed(1)}</Text>
              </View>
            </View>
          </View>

          {/* 4-Column Stats Bar */}
          <Animated.View entering={FadeInDown.delay(40).duration(200)} style={styles.statsBar}>
            <View style={styles.statCell}>
              <Text style={styles.statValue}>{worker.completed_jobs}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statLabel}>
                {t('jobsLabel')}
              </Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.statCell}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statValue}>
                {t('min15')}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statLabel}>
                {t('responseLabel')}
              </Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.statCell}>
              <Text style={styles.statValue}>{Number(worker.distance_km).toFixed(1)} km</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statLabel}>
                {t('distanceLabel')}
              </Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.statCell}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.statRateValue}>
                {formatLkr(Number(worker.hourly_rate_lkr))}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statLabel}>
                {t('perHourLabel')}
              </Text>
            </View>
          </Animated.View>

          {/* About */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('aboutBio')}</Text>
            <Text style={styles.bioText}>{worker.bio}</Text>
          </View>

          {/* Service Coverage Map */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('serviceAreaTitle')}</Text>
              <View style={styles.areaPill}>
                <MapPin size={12} color={Colors.primary} />
                <Text style={styles.areaPillText}>{worker.location_area}</Text>
              </View>
            </View>
            {worker.work_places && worker.work_places.length > 0 ? (
              <View style={styles.workPlacesRow}>
                {worker.work_places.map((place) => (
                  <View key={place} style={styles.workPlaceTag}>
                    <Text style={styles.workPlaceTagText}>{place}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <HomeMap
              address={`${worker.location_area} • ${t('coversUpTo10Km')}`}
              latitude={COLOMBO_REGION.latitude + (Number(worker.distance_km) % 3) * 0.008}
              longitude={COLOMBO_REGION.longitude + (Number(worker.distance_km) % 2) * 0.007}
              height={130}
            />
          </View>

          {/* Available Hours */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('availableHours')}</Text>
            <View style={styles.scheduleCard}>
              {[
                {
                  day: t('monToFri'),
                  hours: worker.working_hours?.monFri
                    ? worker.working_hours.monFri.enabled
                      ? `${worker.working_hours.monFri.start} – ${worker.working_hours.monFri.end}`
                      : t('workerDayOff')
                    : '06:00 AM – 10:00 PM',
                },
                {
                  day: t('saturdayLabel'),
                  hours: worker.working_hours?.saturday
                    ? worker.working_hours.saturday.enabled
                      ? `${worker.working_hours.saturday.start} – ${worker.working_hours.saturday.end}`
                      : t('workerDayOff')
                    : '06:00 AM – 10:00 PM',
                },
                {
                  day: t('sundayLabel'),
                  hours: worker.working_hours?.sunday
                    ? worker.working_hours.sunday.enabled
                      ? `${worker.working_hours.sunday.start} – ${worker.working_hours.sunday.end}`
                      : t('workerDayOff')
                    : '06:00 AM – 10:00 PM',
                },
              ].map((row, idx) => (
                <View
                  key={row.day}
                  style={[
                    styles.scheduleRow,
                    idx < 2 && styles.scheduleDivider,
                  ]}>
                  <Text style={styles.scheduleDay}>{row.day}</Text>
                  <Text style={styles.scheduleHours}>{row.hours}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Work Portfolio (Routes to dedicated Portfolio Gallery screen) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('pastWork')}</Text>
              {rawItems.length > 0 ? (
                <Pressable
                  onPress={() => openPortfolio()}
                  style={styles.seeAllAction}
                  hitSlop={8}>
                  <Text style={styles.viewAllLink}>
                    {t('seeAll')} ({rawItems.length})
                  </Text>
                  <ChevronRight size={15} color={Colors.primaryBright} strokeWidth={2.3} />
                </Pressable>
              ) : null}
            </View>
            {previewPortfolio.length === 0 ? (
              <View style={styles.emptySectionCard}>
                <Text style={styles.emptySectionTitle}>{t('portfolioEmptyTitle')}</Text>
                <Text style={styles.emptySectionSub}>{t('portfolioEmptySub')}</Text>
              </View>
            ) : (
              <View style={styles.portfolioGrid}>
                {previewPortfolio.map((item, idx) => {
                  const extraCount = rawItems.length - 3;
                  const isLastWithMore = idx === 2 && extraCount > 0;
                  return (
                    <Pressable
                      key={`${item.url}-${idx}`}
                      onPress={() => openPortfolio(idx)}
                      style={styles.portfolioTile}>
                      <Image
                        source={{ uri: item.url }}
                        style={styles.portfolioImg}
                        contentFit="cover"
                        transition={150}
                      />
                      {item.description || item.title ? (
                        <View style={styles.portfolioCaptionOverlay}>
                          <Text numberOfLines={2} style={styles.portfolioCaptionText}>
                            {item.title || item.description}
                          </Text>
                        </View>
                      ) : null}
                      {isLastWithMore ? (
                        <View style={styles.portfolioMoreOverlay}>
                          <Text style={styles.portfolioMoreText}>+{extraCount}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* Recent Reviews (Routes to dedicated Reviews & Ratings screen) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('ratingsAndReviews')}</Text>
              {reviews.length > 0 ? (
                <Pressable
                  onPress={openReviews}
                  style={styles.seeAllAction}
                  hitSlop={8}>
                  <Text style={styles.viewAllLink}>
                    {t('seeAll')} ({reviews.length})
                  </Text>
                  <ChevronRight size={15} color={Colors.primaryBright} strokeWidth={2.3} />
                </Pressable>
              ) : null}
            </View>

            {loadingReviews ? (
              <ProfileSkeleton />
            ) : visibleReviews.length === 0 ? (
              <View style={styles.emptySectionCard}>
                <Text style={styles.emptySectionTitle}>{t('reviewsEmptyTitle')}</Text>
                <Text style={styles.emptySectionSub}>{t('reviewsEmptySub')}</Text>
              </View>
            ) : (
              <View style={styles.reviewsList}>
                {visibleReviews.map((rev) => (
                  <Pressable
                    key={rev.id}
                    onPress={openReviews}
                    style={styles.reviewCard}>
                    <View style={styles.reviewTop}>
                      <View style={styles.reviewAuthorRow}>
                        <Text style={styles.reviewAuthor}>{rev.author}</Text>
                        <Text style={styles.reviewDate}>{rev.dateLabel}</Text>
                      </View>
                      <View style={styles.starsRow}>
                        {Array.from({ length: 5 }).map((_, sIdx) => (
                          <Star
                            key={sIdx}
                            size={12}
                            color={Colors.amber}
                            fill={sIdx < rev.rating ? Colors.amber : 'none'}
                          />
                        ))}
                      </View>
                    </View>
                    <Text numberOfLines={3} style={styles.reviewComment}>
                      {rev.comment}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom CTA Bar (Rounded Pill Chat + Book Now) */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(16, insets.bottom + 10) }]}>
        <Pressable onPress={handleChat} style={styles.chatCtaBtn}>
          <MessageSquare size={18} color={Colors.textInverse} strokeWidth={2.1} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.chatCtaText}>
            {t('chatLabel')}
          </Text>
        </Pressable>

        <Pressable onPress={handleBook} disabled={hiring.data !== true}
          style={[styles.bookCtaBtn, hiring.data !== true && { opacity: 0.65 }]}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.bookCtaText}>
            {t(hiring.loading ? 'loadingText' : hiring.data ? 'bookNow' : 'directWorkerUnavailable')}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    padding: Spacing.xxl,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  blueBanner: {
    width: '100%',
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  bannerSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bannerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  bannerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  whiteSheet: {
    marginTop: -28,
    backgroundColor: Colors.background,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.xl,
  },
  avatarOverlapWrap: {
    alignSelf: 'center',
    marginTop: -44,
    position: 'relative',
  },
  avatarBox: {
    width: 90,
    height: 90,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 4,
    borderColor: Colors.background,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.primary,
  },
  onlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#10B981',
    borderWidth: 3,
    borderColor: Colors.background,
  },
  identityCenter: {
    alignItems: 'center',
    gap: 8,
    marginTop: -8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 23,
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  catBadge: {
    maxWidth: '75%',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
  },
  catBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  ratingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.md,
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  statSep: {
    width: 1,
    height: 30,
    backgroundColor: Colors.border,
  },
  statValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  statRateValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13.5,
    color: Colors.primaryBright,
  },
  statLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  seeAllAction: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primaryBright,
  },
  bioText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  areaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
  },
  areaPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  workPlacesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  workPlaceTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  workPlaceTagText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  scheduleCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  scheduleDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  scheduleDay: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  scheduleHours: {
    flexShrink: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  portfolioGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  portfolioTile: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  portfolioImg: {
    width: '100%',
    height: '100%',
  },
  portfolioMoreOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 19, 36, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  portfolioMoreText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textInverse,
  },
  portfolioCaptionOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 5,
    backgroundColor: 'rgba(11, 19, 36, 0.62)',
  },
  portfolioCaptionText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    color: Colors.textInverse,
    lineHeight: 13,
  },
  emptySectionCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 3,
  },
  emptySectionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  emptySectionSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  reviewsList: {
    gap: Spacing.sm,
  },
  reviewCard: {
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 6,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewAuthor: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  reviewDate: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewComment: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  chatCtaBtn: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  chatCtaText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  bookCtaBtn: {
    flex: 1.2,
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.pill,
    backgroundColor: Colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookCtaText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
});
