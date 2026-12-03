import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { Colors, Spacing, Typography } from '@/constants/theme';

interface ConstructionLoaderProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

const STAGE_SIZE = 112;

/**
 * Polished Baas craftsman loader: a smooth rotating cobalt progress arc
 * framing a modern flat-vector Baas pro working with a pivoted wrench.
 */
export function ConstructionLoader({ message, size = 'md' }: ConstructionLoaderProps) {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const workCycle = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.linear }),
      -1,
      false
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    workCycle.value = withRepeat(
      withTiming(1, { duration: 850, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [pulse, spin, workCycle]);

  const ringSpinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));

  const haloPulseStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.55, 0.95]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.95, 1.03]) }],
  }));

  const workerBobStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(workCycle.value, [0, 0.5, 1], [1.2, -1.4, 0.8]) },
      { rotate: `${interpolate(workCycle.value, [0, 1], [-1.5, 1.5])}deg` },
    ],
  }));

  const wrenchArmStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(workCycle.value, [0, 1], [-14, 18])}deg` },
      { translateY: interpolate(workCycle.value, [0, 0.5, 1], [0.8, -1.2, 0.8]) },
    ],
  }));

  const sparkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(workCycle.value, [0, 0.45, 0.85, 1], [0.2, 0.35, 1, 0.5]),
    transform: [{ scale: interpolate(workCycle.value, [0, 0.75, 1], [0.65, 1.15, 0.85]) }],
  }));

  const scale = size === 'sm' ? 0.72 : size === 'lg' ? 1.12 : 1;
  const scaledBox = Math.round(STAGE_SIZE * scale);

  return (
    <View style={styles.container} accessibilityRole="progressbar">
      <View style={[styles.stageBox, { width: scaledBox, height: scaledBox }]}>
        <View style={[styles.stage, { transform: [{ scale }] }]}>
          {/* Soft pulsing radial aura */}
          <Animated.View style={[StyleSheet.absoluteFill, haloPulseStyle]}>
            <Svg width={STAGE_SIZE} height={STAGE_SIZE} viewBox="0 0 112 112">
              <Defs>
                <LinearGradient id="baasDiscGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#EFF6FF" />
                  <Stop offset="1" stopColor="#DBEAFE" />
                </LinearGradient>
              </Defs>
              <Circle cx="56" cy="56" r="43" fill="url(#baasDiscGrad)" />
            </Svg>
          </Animated.View>

          {/* Continuous rotating precision progress arc */}
          <Animated.View style={[StyleSheet.absoluteFill, ringSpinStyle]}>
            <Svg width={STAGE_SIZE} height={STAGE_SIZE} viewBox="0 0 112 112">
              <Circle
                cx="56"
                cy="56"
                r="49"
                stroke="#DBEAFE"
                strokeWidth="3.5"
                fill="none"
              />
              <Circle
                cx="56"
                cy="56"
                r="49"
                stroke={Colors.primaryBright}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="84 224"
                fill="none"
              />
              <Circle cx="56" cy="7" r="3.2" fill={Colors.amber} />
            </Svg>
          </Animated.View>

          {/* Clipped inner portrait frame for the Baas craftsman */}
          <Animated.View style={[StyleSheet.absoluteFill, workerBobStyle]}>
            <Svg width={STAGE_SIZE} height={STAGE_SIZE} viewBox="0 0 112 112">
              <Defs>
                <ClipPath id="workerBadgeClip">
                  <Circle cx="56" cy="56" r="41" />
                </ClipPath>
              </Defs>

              <G clipPath="url(#workerBadgeClip)">
                {/* Subtle studio horizon */}
                <Circle cx="56" cy="56" r="41" fill={Colors.surfaceTint} />
                <Circle cx="56" cy="64" r="30" fill="rgba(255,255,255,0.6)" />

                {/* Shoulders & Baas work jacket */}
                <Path
                  d="M27 100 C27 78 39 69 56 69 C73 69 85 78 85 100 Z"
                  fill={Colors.primary}
                />
                {/* Royal blue vest panel */}
                <Path
                  d="M36 72 C41 69.5 48 69 56 69 C64 69 71 69.5 76 72 L74 100 L38 100 Z"
                  fill={Colors.primaryBright}
                />
                {/* Crisp collar V & undershirt */}
                <Path d="M48 69 L56 80 L64 69 Z" fill="#FFFFFF" />
                {/* Reflective safety vest stripes */}
                <Rect x="39" y="83" width="11" height="4" rx="2" fill={Colors.amber} />
                <Rect x="62" y="83" width="11" height="4" rx="2" fill={Colors.amber} />

                {/* Neck & head */}
                <Rect x="50.5" y="60" width="11" height="11" rx="5" fill="#FDBA74" />
                <Circle cx="56" cy="49" r="14" fill="#FED7AA" />
                {/* Subtle cheek / ear warmth */}
                <Circle cx="42.5" cy="50" r="2.6" fill="#FDBA74" />
                <Circle cx="69.5" cy="50" r="2.6" fill="#FDBA74" />

                {/* Friendly eyes & confident smile */}
                <Circle cx="51" cy="49.5" r="1.6" fill="#0F172A" />
                <Circle cx="61" cy="49.5" r="1.6" fill="#0F172A" />
                <Path
                  d="M52 55 C53.8 57.2 58.2 57.2 60 55"
                  stroke="#9A3412"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  fill="none"
                />

                {/* Hard hat dome + center ridge + brim */}
                <Path
                  d="M40.5 43 C40.5 31.5 47.5 26 56 26 C64.5 26 71.5 31.5 71.5 43 Z"
                  fill="#F59E0B"
                />
                <Path
                  d="M53 26.5 C54.5 25.8 57.5 25.8 59 26.5 L58.2 39 L53.8 39 Z"
                  fill="#FBBF24"
                />
                <Rect x="37" y="40.5" width="38" height="4.5" rx="2.25" fill={Colors.amber} />
                {/* Cobalt badge on helmet */}
                <Rect x="52.5" y="33" width="7" height="5.5" rx="2" fill={Colors.primary} />
              </G>
            </Svg>
          </Animated.View>

          {/* Joint-anchored animated arm + sleek steel wrench */}
          <Animated.View style={[styles.wrenchPivot, wrenchArmStyle]}>
            <Svg width={44} height={44} viewBox="0 0 44 44">
              {/* Forearm sleeve */}
              <Path
                d="M10 34 L21 23"
                stroke={Colors.primary}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              {/* Metallic wrench */}
              <Path
                d="M21 23 L32 12"
                stroke="#475569"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <Path
                d="M22 22 L31 13"
                stroke="#CBD5E1"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              {/* Wrench open head */}
              <Path
                d="M30 8 C33 6 37 7 38 10 L34.5 11.5 L35.5 14 L39 12.5 C39 15.5 36.5 17.5 33.5 17 C30.5 16.5 28.5 13.5 30 8 Z"
                fill="#334155"
              />
              {/* Hand gripping wrench */}
              <Circle cx="21" cy="23" r="4" fill="#FDBA74" />
            </Svg>
          </Animated.View>

          {/* Subtle craft sparkles */}
          <Animated.View style={[styles.sparkWrap, sparkStyle]}>
            <Svg width={20} height={20} viewBox="0 0 20 20">
              <Path
                d="M10 2 L11.4 6.6 L16 8 L11.4 9.4 L10 14 L8.6 9.4 L4 8 L8.6 6.6 Z"
                fill={Colors.amber}
              />
              <Circle cx="16.5" cy="15.5" r="1.6" fill={Colors.primaryBright} />
            </Svg>
          </Animated.View>
        </View>
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  stageBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    position: 'relative',
  },
  wrenchPivot: {
    position: 'absolute',
    left: 55,
    top: 42,
    width: 44,
    height: 44,
  },
  sparkWrap: {
    position: 'absolute',
    right: 12,
    top: 22,
  },
  message: {
    marginTop: 12,
    paddingHorizontal: Spacing.lg,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
});
