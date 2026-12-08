import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  BadgeCheck,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Clock,
  Flag,
  MapPinCheck,
  MessageSquare,
  Navigation,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import type { ChatThreadItem, CustomerJobItem } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight } from '@/utils/haptics';

export const TRACKER_STAGES = [
  { key: 'confirmed', labelKey: 'stageConfirmed' as const, Icon: CalendarCheck },
  { key: 'en_route', labelKey: 'stageOnTheWay' as const, Icon: Navigation },
  { key: 'in_progress', labelKey: 'stageInProgress' as const, Icon: Wrench },
  { key: 'done', labelKey: 'stageDone' as const, Icon: Flag },
] as const;

export const DIRECT_TRACKER_STAGES = [
  { key: 'requested', labelKey: 'directSent' as const, Icon: ClipboardCheck },
  { key: 'confirmed', labelKey: 'stageConfirmed' as const, Icon: CalendarCheck },
  { key: 'arrived', labelKey: 'stageArrived' as const, Icon: MapPinCheck },
  { key: 'in_progress', labelKey: 'stageInProgress' as const, Icon: Wrench },
  { key: 'done', labelKey: 'stageDone' as const, Icon: Flag },
] as const;

export function getTrackerInfo(job: CustomerJobItem, thread?: ChatThreadItem) {
  const eta = thread?.etaText ?? '';
  const etaLower = eta.toLowerCase();

  let stageIndex: 0 | 1 | 2 | 3 = 0;
  let stageTitleKey:
    | 'trackerCompleted'
    | 'trackerInProgress'
    | 'trackerOnTheWay'
    | 'trackerAwaitingApproval'
    | 'trackerConfirmed' = 'trackerConfirmed';
  let etaBadge = `${job.scheduledDateLabel} • ${job.scheduledTimeLabel}`;

  if (job.status === 'completed' || job.status === 'awaiting_completion') {
    stageIndex = 3;
    stageTitleKey = 'trackerCompleted';
    etaBadge = 'Ready for sign-off';
  } else if (
    job.status === 'in_progress' ||
    etaLower.includes('on-site') ||
    etaLower.includes('working')
  ) {
    stageIndex = 2;
    stageTitleKey = 'trackerInProgress';
    etaBadge = eta || 'Pro is on-site';
  } else if (etaLower.includes('arriv') || etaLower.includes('min') || etaLower.includes('way')) {
    stageIndex = 1;
    stageTitleKey = 'trackerOnTheWay';
    etaBadge = eta;
  } else if (job.status === 'pending_approval') {
    stageIndex = 0;
    stageTitleKey = 'trackerAwaitingApproval';
    etaBadge = eta || `${job.scheduledDateLabel} • ${job.scheduledTimeLabel}`;
  } else {
    stageIndex = 0;
    stageTitleKey = 'trackerConfirmed';
    etaBadge = eta || `${job.scheduledDateLabel} • ${job.scheduledTimeLabel}`;
  }

  return { stageIndex, stageTitleKey, etaBadge };
}

interface BookingStageTrackerProps {
  job: CustomerJobItem;
  thread?: ChatThreadItem;
  showJobTitle?: boolean;
  onPressCard?: () => void;
  onPressChat?: () => void;
}

export function BookingStageTracker({
  job,
  thread,
  showJobTitle = false,
  onPressCard,
  onPressChat,
}: BookingStageTrackerProps) {
  const { stageIndex, stageTitleKey, etaBadge } = useMemo(
    () => getTrackerInfo(job, thread),
    [job, thread]
  );

  return (
    <BookingProgressTracker
      workerName={job.workerName}
      workerAvatar={job.workerAvatar}
      verified
      stageIndex={stageIndex}
      stageTitleKey={stageTitleKey}
      badge={etaBadge}
      title={showJobTitle ? job.title : undefined}
      onPressCard={onPressCard}
      onPressChat={onPressChat}
    />
  );
}

export function BookingProgressTracker({
  workerName, workerAvatar, verified, stageIndex, stageTitleKey, badge, title, onPressCard, onPressChat,
  stages = TRACKER_STAGES,
}: {
  workerName: string;
  workerAvatar?: string | null;
  verified?: boolean;
  stageIndex: number;
  stageTitleKey: TranslationKey;
  badge?: string;
  title?: string;
  onPressCard?: () => void;
  onPressChat?: () => void;
  stages?: readonly { key: string; labelKey: TranslationKey; Icon: LucideIcon }[];
}) {
  const { t } = useLanguage();
  const fraction = Math.max(0, stageIndex) / (stages.length - 1);
  const progress = useSharedValue(fraction);
  const pulse = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(fraction, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, fraction]);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(4, progress.value * 100)}%`,
  }));

  const pulseRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.34 }],
    opacity: 0.42 - pulse.value * 0.38,
  }));

  const initials = workerName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const content = (
    <View style={styles.trackerBox}>
      {title ? (
        <View style={styles.headerStrip}>
          <View style={styles.liveDotRow}>
            <View style={styles.liveDot} />
            <Text numberOfLines={1} style={styles.jobTitleTop}>
              {title}
            </Text>
          </View>
          {onPressChat ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                hapticLight();
                onPressChat();
              }}
              hitSlop={8}
              style={styles.chatQuickBtn}>
              <MessageSquare size={13} color={Colors.primary} />
              <Text style={styles.chatQuickText}>{t('chatLabel')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.trackerTopRow}>
        <View style={styles.trackerWorkerLeft}>
          <View style={styles.trackerAvatarWrap}>
            <Text style={styles.trackerAvatarInitials}>{initials || 'BP'}</Text>
            {workerAvatar ? (
              <Image
                source={{ uri: workerAvatar }}
                style={styles.trackerAvatarImg}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={80}
              />
            ) : null}
          </View>
          <View style={styles.trackerWorkerMeta}>
            <View style={styles.trackerNameRow}>
              <Text numberOfLines={1} style={styles.trackerWorkerName}>
                {workerName}
              </Text>
              {verified ? <BadgeCheck size={14} color={Colors.primaryBright} /> : null}
            </View>
            <Text numberOfLines={1} style={styles.trackerStageLabel}>
              {t(stageTitleKey)}
            </Text>
          </View>
        </View>

        {badge ? (
          <View style={styles.trackerEtaPill}>
            <Clock size={12} color={Colors.primary} />
            <Text numberOfLines={1} style={styles.trackerEtaText}>{badge}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.stepperWrap}>
        <View
          style={[
            styles.stepperTrackBg,
            stages.length >= 5 && { left: '10%', right: '10%' },
          ]}>
          <Animated.View style={[styles.stepperTrackFill, fillStyle]} />
        </View>

        <View style={styles.stepperNodesRow}>
          {stages.map((stage, idx) => {
            const isCompleted = idx < stageIndex;
            const isActive = idx === stageIndex;
            const IconComp = stage.Icon;
            return (
              <View key={stage.key} style={styles.stepperNodeCol}>
                <View style={styles.stepperNodeSlot}>
                  {isActive ? (
                    <Animated.View style={[styles.stepperPulseRing, pulseRingStyle]} />
                  ) : null}
                  <View
                    style={[
                      styles.stepperDot,
                      isCompleted && styles.stepperDotDone,
                      isActive && styles.stepperDotActive,
                    ]}>
                    {isCompleted ? (
                      <Check size={12} color={Colors.textInverse} strokeWidth={2.8} />
                    ) : (
                      <IconComp
                        size={12}
                        color={isActive ? Colors.textInverse : Colors.textMuted}
                        strokeWidth={2.2}
                      />
                    )}
                  </View>
                </View>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.stepperLabel,
                    stages.length >= 5 && { fontSize: 9.5 },
                    (isCompleted || isActive) && styles.stepperLabelActive,
                  ]}>
                  {t(stage.labelKey)}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );

  if (onPressCard) {
    return (
      <Pressable
        onPress={() => {
          hapticLight();
          onPressCard();
        }}
        style={({ pressed }) => [pressed && { opacity: 0.92 }]}>
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  trackerBox: {
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  headerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(191, 219, 254, 0.7)',
  },
  liveDotRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
    flexShrink: 0,
  },
  jobTitleTop: {
    flex: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  chatQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    flexShrink: 0,
  },
  chatQuickText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  trackerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  trackerWorkerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trackerAvatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  trackerAvatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13,
    color: Colors.primary,
  },
  trackerAvatarImg: {
    ...StyleSheet.absoluteFillObject,
  },
  trackerWorkerMeta: {
    flex: 1,
    minWidth: 0,
  },
  trackerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trackerWorkerName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  trackerStageLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.primary,
    marginTop: 1,
  },
  trackerEtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    maxWidth: '44%',
  },
  trackerEtaText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textPrimary,
  },
  stepperWrap: {
    position: 'relative',
    paddingTop: 4,
  },
  stepperTrackBg: {
    position: 'absolute',
    top: 17,
    left: '12%',
    right: '12%',
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  stepperTrackFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: Colors.primaryBright,
  },
  stepperNodesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  stepperNodeCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  stepperNodeSlot: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperPulseRing: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primaryBright,
  },
  stepperDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDotDone: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  stepperDotActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  stepperLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10.5,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  stepperLabelActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textPrimary,
  },
});
