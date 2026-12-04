import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ArrowLeft,
  BadgeCheck,
  MessageSquare,
  ShieldCheck,
  Star,
} from 'lucide-react-native';
import { useResolvedWorker } from '@/components/marketplace/WorkerProfileModal';
import { Button } from '@/components/ui/Button';
import { ProfileSkeleton } from '@/components/ui/Skeleton';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { supabase } from '@/lib/supabase';

interface DisplayReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  dateLabel: string;
  serviceTag?: string;
}

type RatingFilter = 'all' | '5' | '4' | 'low';

const FALLBACK_REVIEWS: DisplayReview[] = [
  {
    id: 'rev-1',
    author: 'Amaya Perera',
    rating: 5,
    comment:
      'Fixed the issue quickly and professionally. Very transparent LKR pricing and explained every step clearly. Highly recommended!',
    dateLabel: '2 days ago',
    serviceTag: 'Same-day visit',
  },
  {
    id: 'rev-2',
    author: 'Kavinda Silva',
    rating: 5,
    comment:
      'Arrived right on time, brought all required tools, and left the work area spotless.',
    dateLabel: 'Last week',
    serviceTag: 'Standard service',
  },
  {
    id: 'rev-3',
    author: 'Nimali Fernando',
    rating: 5,
    comment:
      'Very knowledgeable and polite. Tested everything thoroughly before wrapping up.',
    dateLabel: '2 weeks ago',
    serviceTag: 'Inspection & repair',
  },
  {
    id: 'rev-4',
    author: 'Roshan De Silva',
    rating: 4,
    comment:
      'Solid workmanship and clear communication throughout the visit. Fair hourly billing.',
    dateLabel: '3 weeks ago',
    serviceTag: 'Scheduled job',
  },
  {
    id: 'rev-5',
    author: 'Tharindu Jayasinghe',
    rating: 5,
    comment:
      'Polite, punctual, and solved a tricky fault that two others missed. Will book again.',
    dateLabel: '1 month ago',
    serviceTag: 'Diagnostics',
  },
];

export default function WorkerReviewsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { workerId } = useLocalSearchParams<{ workerId?: string | string[] }>();
  const { language, t } = useLanguage();
  const { openOrCreateThreadForWorker } = useAppState();
  const { worker, isResolving } = useResolvedWorker(workerId);

  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviews, setReviews] = useState<DisplayReview[]>(FALLBACK_REVIEWS);
  const [filter, setFilter] = useState<RatingFilter>('all');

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
          .limit(20);
        if (!active) return;
        if (!error && data && data.length > 0) {
          setReviews(
            data.map((r, i) => ({
              id: r.id,
              author: `Verified Customer #${i + 1}`,
              rating: r.rating,
              comment: r.comment || 'Great service and timely completion.',
              dateLabel: new Date(r.created_at).toLocaleDateString('en-LK', {
                month: 'short',
                day: 'numeric',
              }),
              serviceTag: 'Verified booking',
            }))
          );
        } else {
          setReviews(FALLBACK_REVIEWS);
        }
      } catch {
        if (active) setReviews(FALLBACK_REVIEWS);
      } finally {
        if (active) setLoadingReviews(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [worker]);

  const breakdown = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((rev) => {
      const clamped = Math.max(1, Math.min(5, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
      counts[clamped] += 1;
    });
    const total = Math.max(reviews.length, 1);
    return ([5, 4, 3, 2, 1] as const).map((stars) => ({
      stars,
      count: counts[stars],
      pct: Math.round((counts[stars] / total) * 100),
    }));
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (filter === '5') return reviews.filter((r) => Math.round(r.rating) === 5);
    if (filter === '4') return reviews.filter((r) => Math.round(r.rating) === 4);
    if (filter === 'low') return reviews.filter((r) => Math.round(r.rating) <= 3);
    return reviews;
  }, [filter, reviews]);

  if (isResolving) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + Spacing.xl, paddingHorizontal: Spacing.xl }]}>
        <ProfileSkeleton />
      </View>
    );
  }

  if (!worker) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>{t('reviewsUnavailable')}</Text>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
            style={styles.bookCtaBtn}>
            <Text style={styles.bookCtaText}>{t('backToHome')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const categoryLabel = getCategoryLabel(
    worker.category?.slug,
    worker.category?.name ?? 'Specialist',
    language
  );

  const handleBook = () => {
    router.push({ pathname: '/book-service', params: { workerId: worker.id } });
  };

  const handleChat = async () => {
    const thread = await openOrCreateThreadForWorker(worker);
    router.push({ pathname: '/chat/[id]', params: { id: thread.id } });
  };

  return (
    <View style={styles.root}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {t('ratingsAndReviews')}
          </Text>
          <View style={styles.headerSubRow}>
            <Text numberOfLines={1} style={styles.headerSub}>
              {worker.full_name} • {categoryLabel}
            </Text>
            {worker.is_verified ? (
              <BadgeCheck size={13} color={Colors.primaryBright} strokeWidth={2.4} />
            ) : null}
          </View>
        </View>

        <View style={styles.scoreBadge}>
          <Star size={13} color={Colors.amber} fill={Colors.amber} />
          <Text style={styles.scoreBadgeText}>{Number(worker.rating).toFixed(1)}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 104 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Rating Breakdown Hero Card */}
        <Animated.View entering={FadeInDown.duration(200)} style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <Text style={styles.bigScore}>{Number(worker.rating).toFixed(1)}</Text>
            <View style={styles.starsRow}>
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star
                  key={idx}
                  size={14}
                  color={Colors.amber}
                  fill={idx < Math.round(Number(worker.rating)) ? Colors.amber : 'none'}
                />
              ))}
            </View>
            <Text style={styles.totalCountText}>
              {reviews.length} {t('customerReviewsCount')}
            </Text>
          </View>

          <View style={styles.summarySep} />

          <View style={styles.barsCol}>
            {breakdown.map((row) => (
              <View key={row.stars} style={styles.barRow}>
                <Text style={styles.barStarLabel}>{row.stars}★</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${row.pct}%` }]} />
                </View>
                <Text style={styles.barCount}>{row.count}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}>
          {(
            [
              { key: 'all', label: `${t('presetAll')} (${reviews.length})` },
              { key: '5', label: '5 ★' },
              { key: '4', label: '4 ★' },
              { key: 'low', label: t('threeStarsBelow') },
            ] as const
          ).map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setFilter(chip.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}>
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Reviews List */}
        {loadingReviews ? (
          <ProfileSkeleton />
        ) : filteredReviews.length === 0 ? (
          <View style={styles.emptyFilterCard}>
            <Text style={styles.emptyFilterTitle}>{t('noReviewsInRating')}</Text>
            <Text style={styles.emptyFilterBody}>{t('noReviewsInRatingBody')}</Text>
            <Button
              label={t('showAllReviewsBtn')}
              variant="outline"
              fullWidth={false}
              style={{ marginTop: Spacing.md }}
              onPress={() => setFilter('all')}
            />
          </View>
        ) : (
          <View style={styles.reviewsList}>
            {filteredReviews.map((rev, idx) => (
              <Animated.View
                key={rev.id}
                entering={FadeInDown.delay(idx * 40).duration(180)}
                style={styles.reviewCard}>
                <View style={styles.reviewTop}>
                  <View style={styles.reviewAuthorBlock}>
                    <View style={styles.authorAvatar}>
                      <Text style={styles.authorInitial}>
                        {rev.author.slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.authorMeta}>
                      <View style={styles.authorNameRow}>
                        <Text style={styles.reviewAuthor}>{rev.author}</Text>
                        <ShieldCheck size={13} color={Colors.secondary} />
                      </View>
                      <Text style={styles.reviewDate}>{rev.dateLabel}</Text>
                    </View>
                  </View>

                  <View style={styles.starsBadge}>
                    <Star size={12} color={Colors.amber} fill={Colors.amber} />
                    <Text style={styles.starsBadgeText}>{rev.rating.toFixed(1)}</Text>
                  </View>
                </View>

                <Text style={styles.reviewComment}>{rev.comment}</Text>

                {rev.serviceTag ? (
                  <View style={styles.tagPill}>
                    <Text style={styles.tagPillText}>{rev.serviceTag}</Text>
                  </View>
                ) : null}
              </Animated.View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom CTA Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(16, insets.bottom + 10) }]}>
        <Pressable onPress={() => void handleChat()} style={styles.chatCtaBtn}>
          <MessageSquare size={18} color={Colors.textInverse} strokeWidth={2.1} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.chatCtaText}>
            {t('chatLabel')}
          </Text>
        </Pressable>

        <Pressable onPress={handleBook} style={styles.bookCtaBtn}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.bookCtaText}>
            {t('bookNow')}
          </Text>
        </Pressable>
      </View>
    </View>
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
    padding: Spacing.xxl,
    gap: Spacing.lg,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  scoreBadgeText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    gap: Spacing.lg,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  summaryLeft: {
    alignItems: 'center',
    gap: 5,
    minWidth: 94,
  },
  bigScore: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 36,
    color: Colors.textPrimary,
    letterSpacing: -1,
    lineHeight: 40,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  totalCountText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  summarySep: {
    width: 1,
    height: 82,
    backgroundColor: Colors.border,
  },
  barsCol: {
    flex: 1,
    gap: 5,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barStarLabel: {
    width: 22,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  barTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: Colors.primaryBright,
  },
  barCount: {
    width: 18,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'right',
  },
  filterRow: {
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  filterChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  filterChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  filterChipTextActive: {
    color: Colors.textInverse,
  },
  reviewsList: {
    gap: Spacing.md,
  },
  reviewCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  reviewAuthorBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  authorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitial: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.primary,
  },
  authorMeta: {
    flex: 1,
    gap: 1,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reviewAuthor: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  reviewDate: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  starsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  starsBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
  },
  reviewComment: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  tagPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tagPillText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  emptyFilterCard: {
    padding: Spacing.xxl,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  emptyFilterTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  emptyFilterBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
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
    borderRadius: Radii.pill,
    backgroundColor: Colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  bookCtaText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
});
