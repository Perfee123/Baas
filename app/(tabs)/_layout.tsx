import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Briefcase, Home, MessageSquare, User } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

const TAB_ICONS: Record<string, typeof Home> = {
  index: Home,
  bookings: Briefcase,
  chats: MessageSquare,
  profile: User,
};

const VISIBLE_TABS = new Set(['index', 'bookings', 'chats', 'profile']);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface TabDockItemProps {
  label: string;
  accessibilityLabel?: string;
  isFocused: boolean;
  IconComponent: typeof Home;
  onPress: () => void;
}

function TabDockItem({
  label,
  accessibilityLabel,
  isFocused,
  IconComponent,
  onPress,
}: TabDockItemProps) {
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
        scale.value = withTiming(0.93, { duration: 90 });
      }}
      onPressOut={() => {
        scale.value = withTiming(1, { duration: 110 });
      }}
      style={[styles.tabItem, animatedStyle]}>
      <View style={[styles.activeBar, isFocused && styles.activeBarVisible]} />
      <View style={[styles.iconWrap, isFocused && styles.iconWrapActive]}>
        <IconComponent
          size={20}
          color={isFocused ? Colors.textPrimary : Colors.textSecondary}
          strokeWidth={isFocused ? 2.3 : 1.8}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function LmtGoFloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockOuter,
        {
          bottom: Math.max(12, insets.bottom + 8),
        },
      ]}>
      <View style={styles.dock}>
        {state.routes
          .filter((route) => VISIBLE_TABS.has(route.name))
          .map((route) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const routeIndex = state.routes.findIndex((r) => r.key === route.key);
            const isFocused = state.index === routeIndex;
            const IconComponent = TAB_ICONS[route.name] ?? Home;

            const handlePress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                if (Platform.OS !== 'web') {
                  void Haptics.selectionAsync();
                }
                navigation.navigate(route.name);
              }
            };

            return (
              <TabDockItem
                key={route.key}
                label={label}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                isFocused={isFocused}
                IconComponent={IconComponent}
                onPress={handlePress}
              />
            );
          })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <LmtGoFloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="bookings" options={{ title: 'Jobs' }} />
      <Tabs.Screen name="chats" options={{ title: 'Chat' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="explore" options={{ href: null, title: 'Services' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockOuter: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    alignItems: 'center',
  },
  dock: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: Colors.background,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.09,
    shadowRadius: 20,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingTop: 4,
  },
  activeBar: {
    width: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  activeBarVisible: {
    backgroundColor: Colors.accent,
  },
  iconWrap: {
    width: 34,
    height: 28,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconWrapActive: {
    backgroundColor: 'rgba(17, 24, 39, 0.06)',
  },
  tabLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  tabLabelActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textPrimary,
  },
});
