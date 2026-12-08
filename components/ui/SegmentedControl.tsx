import React, { useEffect } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Colors, Radii, Typography } from '@/constants/theme';
import { hapticSelect } from '@/utils/haptics';

interface SegmentOption<T extends string> {
  key: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  const width = useSharedValue(0);
  const count = useSharedValue(Math.max(options.length, 1));
  const index = useSharedValue(Math.max(0, options.findIndex((o) => o.key === value)));

  useEffect(() => {
    count.value = Math.max(options.length, 1);
    index.value = withSpring(Math.max(0, options.findIndex((o) => o.key === value)), {
      damping: 22,
      stiffness: 340,
      mass: 0.85,
    });
  }, [count, index, options, value]);

  const pillStyle = useAnimatedStyle(() => {
    const w = width.value / count.value;
    return {
      width: Math.max(w - 4, 0),
      transform: [{ translateX: index.value * w + 2 }],
    };
  });

  const onLayout = (event: LayoutChangeEvent) => {
    width.value = event.nativeEvent.layout.width;
  };

  return (
    <View onLayout={onLayout} style={styles.track}>
      <Animated.View style={[styles.pill, pillStyle]} />
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => {
              if (!active) {
                hapticSelect();
                onChange(option.key);
              }
            }}
            style={styles.item}>
            <Text numberOfLines={1} style={[styles.label, active && styles.labelActive]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 3,
    position: 'relative',
    overflow: 'hidden',
  },
  pill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  item: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    zIndex: 1,
  },
  label: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  labelActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.accent,
  },
});
