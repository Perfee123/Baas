import React, { useEffect } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import type { LucideIcon } from 'lucide-react-native';
import { Colors, Typography } from '@/constants/theme';
import { hapticLight, hapticSelect } from '@/utils/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FloatingTabBar({ state, descriptors, navigation, icons, badges }: BottomTabBarProps & {
  icons: Partial<Record<string, LucideIcon>>;
  badges?: Record<string, number>;
}) {
  const insets = useSafeAreaInsets();

  const visibleRoutes = state.routes.filter((route) => icons[route.name]);
  const focusedVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex((route) => state.routes[state.index]?.key === route.key)
  );

  const trackWidth = useSharedValue(0);
  const routeCount = useSharedValue(Math.max(visibleRoutes.length, 1));
  const activeIndex = useSharedValue(focusedVisibleIndex);

  useEffect(() => {
    routeCount.value = Math.max(visibleRoutes.length, 1);
    activeIndex.value = withSpring(focusedVisibleIndex, {
      damping: 22,
      stiffness: 360,
      mass: 0.78,
    });
  }, [activeIndex, focusedVisibleIndex, routeCount, visibleRoutes.length]);

  const activePillStyle = useAnimatedStyle(() => {
    const slot = trackWidth.value / routeCount.value;
    const width = Math.max(slot - 8, 44);
    return {
      width,
      transform: [{ translateX: activeIndex.value * slot + (slot - width) / 2 }],
    };
  });

  const onTrackLayout = (event: LayoutChangeEvent) => {
    trackWidth.value = event.nativeEvent.layout.width;
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.floatingAnchor,
        {
          bottom: Math.max(12, insets.bottom + 4),
        },
      ]}>
      <View style={styles.floatingShell}>
        {Platform.OS !== 'web' ? (
          <BlurView
            intensity={85}
            tint="light"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        ) : null}
        <View style={styles.floatingBackdropTint} pointerEvents="none" />

        <View onLayout={onTrackLayout} style={styles.track}>
          <Animated.View style={[styles.activeBubble, activePillStyle]} />

          {visibleRoutes.map((route) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const isFocused = state.routes[state.index]?.key === route.key;
            const IconComponent = icons[route.name];
            if (!IconComponent) return null;
            const badgeCount = badges?.[route.name] ?? 0;

            return (
              <TabItem
                key={route.key}
                label={label}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                isFocused={isFocused}
                badgeCount={badgeCount}
                IconComponent={IconComponent}
                onPress={() => {
                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (isFocused) {
                    hapticLight();
                    return;
                  }
                  if (!event.defaultPrevented) {
                    hapticSelect();
                    navigation.navigate(route.name);
                  }
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TabItem({
  label,
  accessibilityLabel,
  isFocused,
  badgeCount,
  IconComponent,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  isFocused: boolean;
  badgeCount: number;
  IconComponent: LucideIcon;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withTiming(0.92, { duration: 60 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 20, stiffness: 360 });
      }}
      style={[styles.tabItem, animatedStyle]}>
      <View style={styles.iconWrap}>
        <IconComponent
          size={20}
          color={isFocused ? Colors.primaryBright : Colors.textSecondary}
          strokeWidth={isFocused ? 2.4 : 1.85}
        />
        {badgeCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeCount > 9 ? '9+' : badgeCount}</Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.72}
        allowFontScaling={false}
        style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  floatingAnchor: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 40,
  },
  floatingShell: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.92)',
    backgroundColor: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.86)',
    paddingVertical: 6,
    paddingHorizontal: 6,
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.11,
    shadowRadius: 22,
    elevation: 12,
  },
  floatingBackdropTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  track: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  activeBubble: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: 'rgba(191, 219, 254, 0.7)',
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 2,
    zIndex: 1,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 22,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  badgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 9,
    color: Colors.textInverse,
  },
  tabLabel: {
    width: '100%',
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10.5,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  tabLabelActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primaryBright,
  },
});
