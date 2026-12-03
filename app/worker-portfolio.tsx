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
import { Image } from 'expo-image';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageSquare,
  X,
} from 'lucide-react-native';
import { useResolvedWorker } from '@/components/marketplace/WorkerProfileModal';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ProfileSkeleton } from '@/components/ui/Skeleton';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';

const EXTRA_PORTFOLIO_URLS = [
  'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=900',
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=900',
  'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=900',
  'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=900',
  'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=900',
  'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=900',
];

const PROJECT_LABELS = [
  'Full system installation & testing',
  'Precision repair & safety check',
  'Residential upgrade project',
  'Preventive maintenance service',
  'Clean finish & quality inspection',
  'On-site diagnostics & completion',
];

export default function WorkerPortfolioScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { workerId, photoIndex } = useLocalSearchParams<{
    workerId?: string | string[];
    photoIndex?: string;
  }>();
  const { language, t } = useLanguage();
  const { openOrCreateThreadForWorker } = useAppState();
  const { worker, isResolving } = useResolvedWorker(workerId);

  const portfolioItems = useMemo(() => {
    const urls = Array.from(
      new Set([...(worker?.portfolio_urls ?? []), ...EXTRA_PORTFOLIO_URLS])
    ).slice(0, 6);
    const area = worker?.location_area ?? 'Colombo';
    return urls.map((url, idx) => ({
      url,
      title: PROJECT_LABELS[idx % PROJECT_LABELS.length],
      area,
    }));
  }, [worker?.location_area, worker?.portfolio_urls]);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (photoIndex !== undefined && photoIndex !== '') {
      const parsed = Number(photoIndex);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed < portfolioItems.length) {
        setActiveIndex(parsed);
      }
    }
  }, [photoIndex, portfolioItems.length]);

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
          <Text style={styles.emptyTitle}>{t('portfolioUnavailable')}</Text>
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

  const featuredItem = portfolioItems[0];
  const gridItems = portfolioItems.slice(1);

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
          <View style={styles.headerNameRow}>
            <Text numberOfLines={1} style={styles.headerTitle}>
              {t('pastWork')}
            </Text>
          </View>
          <View style={styles.headerSubRow}>
            <Text numberOfLines={1} style={styles.headerSub}>
              {worker.full_name} • {categoryLabel}
            </Text>
            {worker.is_verified ? (
              <BadgeCheck size={13} color={Colors.primaryBright} strokeWidth={2.4} />
            ) : null}
          </View>
        </View>

        <View style={styles.countPill}>
          <Camera size={13} color={Colors.primary} />
          <Text style={styles.countPillText}>{portfolioItems.length}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 104 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Featured Hero Project Photo */}
        {featuredItem ? (
          <Animated.View entering={FadeInDown.duration(200)}>
            <Pressable
              onPress={() => setActiveIndex(0)}
              style={styles.featuredCard}>
              <Image
                source={{ uri: featuredItem.url }}
                style={styles.featuredImg}
                contentFit="cover"
                transition={180}
              />
              <View style={styles.featuredScrim} />
              <View style={styles.featuredContent}>
                <View style={styles.featuredTopBadge}>
                  <BadgeCheck size={12} color={Colors.primaryBright} />
                  <Text style={styles.featuredTopBadgeText}>{t('verifiedWorkBadge')}</Text>
                </View>
                <Text numberOfLines={1} style={styles.featuredTitle}>
                  {featuredItem.title}
                </Text>
                <View style={styles.featuredLocRow}>
                  <MapPin size={12} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.featuredLocText}>{featuredItem.area}</Text>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        ) : null}

        {/* 2-Column Photo Grid */}
        <View style={styles.gridHeader}>
          <Text style={styles.gridSectionTitle}>{t('recentProjectsTitle')}</Text>
          <Text style={styles.gridHint}>{t('tapPhotoInspect')}</Text>
        </View>

        <View style={styles.grid}>
          {gridItems.map((item, idx) => {
            const realIndex = idx + 1;
            return (
              <Animated.View
                key={`${item.url}-${realIndex}`}
                entering={FadeInDown.delay(idx * 45).duration(200)}
                style={styles.gridCell}>
                <Pressable
                  onPress={() => setActiveIndex(realIndex)}
                  style={styles.gridCard}>
                  <View style={styles.gridImageBox}>
                    <Image
                      source={{ uri: item.url }}
                      style={styles.gridImage}
                      contentFit="cover"
                      transition={160}
                    />
                    <View style={styles.indexPill}>
                      <Text style={styles.indexPillText}>#{realIndex + 1}</Text>
                    </View>
                  </View>
                  <View style={styles.gridMeta}>
                    <Text numberOfLines={2} style={styles.gridTitle}>
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.gridArea}>
                      {item.area}
                    </Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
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

      {/* Fullscreen Lightbox Viewer */}
      <BottomSheetModal
        visible={activeIndex !== null}
        onClose={() => setActiveIndex(null)}
        variant="fullscreen"
        backdropColor="rgba(11, 19, 36, 0.96)"
        closeOnBackdropPress={false}
        sheetStyle={{ flex: 1, backgroundColor: 'rgba(11, 19, 36, 0.96)' }}>
        <View style={styles.lightboxBackdrop}>
          <View style={[styles.lightboxTop, { paddingTop: insets.top + Spacing.md }]}>
            <View style={styles.lightboxCounterPill}>
              <Text style={styles.lightboxCounterText}>
                {activeIndex !== null ? activeIndex + 1 : 1} / {portfolioItems.length}
              </Text>
            </View>
            <Pressable
              onPress={() => setActiveIndex(null)}
              style={styles.lightboxCloseBtn}
              hitSlop={8}>
              <X size={20} color={Colors.textInverse} />
            </Pressable>
          </View>

          {activeIndex !== null && portfolioItems[activeIndex] ? (
            <Animated.View entering={FadeIn.duration(160)} style={styles.lightboxStage}>
              <Image
                source={{ uri: portfolioItems[activeIndex].url }}
                style={styles.lightboxImg}
                contentFit="contain"
              />

              <View style={styles.lightboxCaptionCard}>
                <Text style={styles.lightboxTitle}>
                  {portfolioItems[activeIndex].title}
                </Text>
                <Text style={styles.lightboxSub}>
                  {t('completedByPrefix')}
                  {worker.full_name} • {portfolioItems[activeIndex].area}
                </Text>
              </View>
            </Animated.View>
          ) : null}

          <View
            style={[
              styles.lightboxBottom,
              { paddingBottom: Math.max(20, insets.bottom + 12) },
            ]}>
            <View style={styles.lightboxNavRow}>
              <Pressable
                onPress={() =>
                  setActiveIndex((prev) =>
                    prev === null
                      ? 0
                      : (prev - 1 + portfolioItems.length) % portfolioItems.length
                  )
                }
                style={styles.lightboxNavBtn}>
                <ChevronLeft size={20} color={Colors.textInverse} />
                <Text style={styles.lightboxNavText}>{t('previousBtn')}</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setActiveIndex((prev) =>
                    prev === null ? 0 : (prev + 1) % portfolioItems.length
                  )
                }
                style={styles.lightboxNavBtn}>
                <Text style={styles.lightboxNavText}>{t('nextBtn')}</Text>
                <ChevronRight size={20} color={Colors.textInverse} />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbRow}>
              {portfolioItems.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <Pressable
                    key={`thumb-${idx}`}
                    onPress={() => setActiveIndex(idx)}
                    style={[styles.thumbBox, selected && styles.thumbBoxSelected]}>
                    <Image
                      source={{ uri: item.url }}
                      style={styles.thumbImg}
                      contentFit="cover"
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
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
  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  countPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    gap: Spacing.lg,
  },
  featuredCard: {
    height: 214,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  featuredImg: {
    ...StyleSheet.absoluteFillObject,
  },
  featuredScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 19, 36, 0.42)',
  },
  featuredContent: {
    padding: Spacing.lg,
    gap: 4,
  },
  featuredTopBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    marginBottom: 4,
  },
  featuredTopBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  featuredTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textInverse,
  },
  featuredLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  featuredLocText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  gridSectionTitle: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  gridHint: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.md,
  },
  gridCell: {
    width: '48%',
  },
  gridCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  gridImageBox: {
    width: '100%',
    aspectRatio: 1.08,
    backgroundColor: Colors.surfaceTint,
    position: 'relative',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  indexPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(11, 19, 36, 0.65)',
  },
  indexPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.textInverse,
  },
  gridMeta: {
    padding: Spacing.md,
    gap: 3,
  },
  gridTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  gridArea: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textMuted,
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
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 19, 36, 0.96)',
    justifyContent: 'space-between',
  },
  lightboxTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  lightboxCounterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  lightboxCounterText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
  },
  lightboxCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxStage: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  lightboxImg: {
    width: '100%',
    height: 360,
    borderRadius: 20,
  },
  lightboxCaptionCard: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.10)',
    gap: 3,
  },
  lightboxTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 15,
    color: Colors.textInverse,
  },
  lightboxSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.75)',
  },
  lightboxBottom: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  lightboxNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lightboxNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  lightboxNavText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13,
    color: Colors.textInverse,
  },
  thumbRow: {
    gap: Spacing.sm,
  },
  thumbBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    opacity: 0.65,
  },
  thumbBoxSelected: {
    borderColor: Colors.primaryBright,
    opacity: 1,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
});
