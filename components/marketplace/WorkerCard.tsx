import React, { memo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BadgeCheck, Star } from 'lucide-react-native';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import type { DirectoryWorker as Worker } from '@/types/database';
import { hapticLight } from '@/utils/haptics';
import { formatLkr, formatWorkerRating } from '@/utils/validation';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function getInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BP';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface WorkerCardProps {
  worker: Worker;
  index?: number;
  onBookPress: (worker: Worker) => void;
  onProfilePress?: (worker: Worker) => void;
}

export const WorkerCard = memo(function WorkerCard({
  worker,
  index = 0,
  onBookPress,
  onProfilePress,
}: WorkerCardProps) {
  const { language, t } = useLanguage();
  const cardScale = useSharedValue(1);
  const btnScale = useSharedValue(1);
  const [imgFailed, setImgFailed] = useState(false);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: cardScale.value }],
  }));

  const btnAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.value }],
  }));

  const showPhoto = Boolean(worker.avatar_url) && !imgFailed;
  const initials = getInitials(worker.full_name);
  const categoryName = getCategoryLabel(
    worker.category?.slug,
    worker.category?.name ?? 'Specialist',
    language
  );
  const badgeLabel = `${t('expertPrefix')}${categoryName}`.toUpperCase();

  return (
    <AnimatedPressable
      onPress={() => {
        hapticLight();
        if (onProfilePress) {
          onProfilePress(worker);
        } else {
          onBookPress(worker);
        }
      }}
      onPressIn={() => {
        cardScale.value = withTiming(0.986, { duration: 75 });
      }}
      onPressOut={() => {
        cardScale.value = withSpring(1, { damping: 20, stiffness: 340 });
      }}
      style={[styles.workerCard, cardAnimatedStyle]}>
        <View style={styles.topRow}>
          {/* Circular Avatar + Online Indicator Dot */}
          <View style={styles.avatarContainer}>
            <View style={styles.avatarWrap}>
              <Text style={styles.avatarInitials}>{initials}</Text>
              {showPhoto && worker.avatar_url ? (
                <Image
                  source={{ uri: worker.avatar_url }}
                  style={styles.avatarImgOverlay}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                  onError={() => setImgFailed(true)}
                />
              ) : null}
            </View>
            {worker.is_available ? <View style={styles.onlineDot} /> : null}
          </View>

          <View style={styles.infoCol}>
            <View style={styles.tagRow}>
              <View style={styles.categoryBadge}>
                <Text numberOfLines={1} style={styles.categoryBadgeText}>
                  {badgeLabel}
                </Text>
              </View>
            </View>

            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={styles.workerName}>
                {worker.full_name}
              </Text>
              {worker.is_verified ? (
                <BadgeCheck size={16} color={Colors.primaryBright} strokeWidth={2.3} />
              ) : null}
            </View>

            <Text numberOfLines={1} style={styles.subLine}>
              {categoryName} • {Number(worker.distance_km).toFixed(1)} km
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* 3-Column Metrics + Book Now CTA */}
        <View style={styles.footerRow}>
          <View style={styles.metricCol}>
            <Text numberOfLines={1} style={styles.metricLabel}>{t('ratingLabel')}</Text>
            <View style={styles.ratingValueRow}>
              <Star size={14} color={Colors.amber} fill={Colors.amber} />
              <Text style={styles.metricValue}>
                {formatWorkerRating(worker.rating, worker.completed_jobs)}
              </Text>
            </View>
          </View>

          <View style={styles.metricCol}>
            <Text numberOfLines={1} style={styles.metricLabel}>{t('jobsLabel')}</Text>
            <Text style={styles.metricValue}>{worker.completed_jobs}</Text>
          </View>

          <View style={styles.rateCol}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.rateValue}>
              {formatLkr(Number(worker.hourly_rate_lkr))}
              <Text style={styles.rateUnit}>{t('perHr')}</Text>
            </Text>
          </View>

          <AnimatedPressable
            onPress={() => {
              hapticLight();
              onBookPress(worker);
            }}
            onPressIn={() => {
              btnScale.value = withTiming(0.94, { duration: 75 });
            }}
            onPressOut={() => {
              btnScale.value = withTiming(1, { duration: 100 });
            }}
            style={[styles.bookNowBtn, btnAnimatedStyle]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.bookNowText}>
              {t('bookNow')}
            </Text>
          </AnimatedPressable>
        </View>
      </AnimatedPressable>
  );
});

const styles = StyleSheet.create({
  workerCard: {
    backgroundColor: Colors.background,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#0B1324',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.04,
          shadowRadius: 10,
        }
      : {
          elevation: 0,
        }),
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImgOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.primary,
  },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  categoryBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    flexShrink: 1,
  },
  categoryBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: Colors.primary,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  ratingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  subLine: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.surfaceMuted,
    marginVertical: Spacing.md,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  metricCol: {
    gap: 2,
  },
  ratingValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rateCol: {
    flexShrink: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  metricLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  metricValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  rateValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  rateUnit: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  bookNowBtn: {
    backgroundColor: Colors.textPrimary,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    minHeight: 40,
    maxWidth: '44%',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bookNowText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textInverse,
  },
});
