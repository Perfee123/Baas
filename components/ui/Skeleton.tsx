import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Colors, Spacing } from '@/constants/theme';

interface ShimmerBlockProps {
  width?: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function ShimmerBlock({
  width = '100%',
  height,
  borderRadius = 12,
  style,
}: ShimmerBlockProps) {
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 680, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.65, { duration: 680, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: '#F8FAFF',
          borderWidth: 1,
          borderColor: '#EEF2FF',
        },
        pulseStyle,
        style,
      ]}
    />
  );
}

export function WorkerCardSkeleton() {
  return (
    <View style={styles.workerCard}>
      <View style={styles.row}>
        <View style={styles.avatarRing}>
          <ShimmerBlock width={58} height={58} borderRadius={29} />
        </View>
        <View style={styles.metaCol}>
          <ShimmerBlock width={116} height={18} borderRadius={9999} />
          <ShimmerBlock width="68%" height={18} borderRadius={8} />
          <ShimmerBlock width="46%" height={13} borderRadius={6} />
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.footerRow}>
        <View style={styles.metricCol}>
          <ShimmerBlock width={34} height={10} borderRadius={4} />
          <ShimmerBlock width={40} height={16} borderRadius={6} />
        </View>
        <View style={styles.metricCol}>
          <ShimmerBlock width={28} height={10} borderRadius={4} />
          <ShimmerBlock width={34} height={16} borderRadius={6} />
        </View>
        <ShimmerBlock width={76} height={18} borderRadius={7} />
        <ShimmerBlock width={92} height={38} borderRadius={9999} />
      </View>
    </View>
  );
}

export function HomeSkeleton() {
  return (
    <View style={styles.homeWrap}>
      <ShimmerBlock width="100%" height={92} borderRadius={22} />
      <View style={styles.gridRow}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View key={i} style={styles.catBlock}>
            <ShimmerBlock width={68} height={74} borderRadius={18} />
            <ShimmerBlock width={52} height={11} borderRadius={6} />
          </View>
        ))}
      </View>
      <ShimmerBlock width="100%" height={154} borderRadius={20} />
      <WorkerCardSkeleton />
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View style={styles.profileWrap}>
      <View style={styles.row}>
        <ShimmerBlock width={44} height={44} borderRadius={22} />
        <View style={{ flex: 1, gap: 8 }}>
          <ShimmerBlock width="58%" height={16} borderRadius={7} />
          <ShimmerBlock width="38%" height={12} borderRadius={6} />
        </View>
      </View>
      <ShimmerBlock width="100%" height={76} borderRadius={16} />
      <ShimmerBlock width="100%" height={76} borderRadius={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  sweepWrap: {
    width: 180,
  },
  workerCard: {
    backgroundColor: Colors.background,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  metaCol: {
    flex: 1,
    gap: 7,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.surfaceTint,
    marginVertical: Spacing.md,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  metricCol: {
    gap: 5,
  },
  homeWrap: {
    gap: Spacing.xl,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  catBlock: {
    alignItems: 'center',
    gap: 8,
  },
  profileWrap: {
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
});
