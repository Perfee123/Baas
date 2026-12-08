import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Obsidian pill button with Reanimated spring press feedback and tactile haptics.
 */
export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  style,
  fullWidth = true,
  onPress,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn: PressableProps['onPressIn'] = (event) => {
    if (!isDisabled) {
      scale.value = withSpring(0.96, { damping: 16, stiffness: 340 });
    }
    onPressIn?.(event);
  };

  const handlePressOut: PressableProps['onPressOut'] = (event) => {
    scale.value = withSpring(1, { damping: 14, stiffness: 280 });
    onPressOut?.(event);
  };

  const handlePress: PressableProps['onPress'] = (event) => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress?.(event);
  };

  const variantContainerStyle =
    variant === 'primary'
      ? styles.primaryContainer
      : variant === 'secondary'
        ? styles.secondaryContainer
        : variant === 'outline'
          ? styles.outlineContainer
          : variant === 'danger'
            ? styles.dangerContainer
            : styles.ghostContainer;

  const variantLabelStyle =
    variant === 'primary'
      ? styles.primaryLabel
      : variant === 'secondary'
        ? styles.secondaryLabel
        : variant === 'outline'
          ? styles.outlineLabel
          : variant === 'danger'
            ? styles.dangerLabel
            : styles.ghostLabel;

  const spinnerColor =
    variant === 'primary' || variant === 'danger' ? Colors.textInverse : Colors.accent;

  return (
    <AnimatedPressable
      {...rest}
      disabled={isDisabled}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.base,
        fullWidth && styles.fullWidth,
        variantContainerStyle,
        isDisabled && styles.disabled,
        animatedStyle,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {leftIcon}
          <Text numberOfLines={2} style={[styles.labelBase, variantLabelStyle]}>{label}</Text>
          {rightIcon}
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  fullWidth: {
    width: '100%',
  },
  primaryContainer: {
    backgroundColor: Colors.accent,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  secondaryContainer: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  outlineContainer: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ghostContainer: {
    backgroundColor: 'transparent',
    height: 40,
    paddingHorizontal: Spacing.md,
  },
  dangerContainer: {
    backgroundColor: Colors.error,
    borderWidth: 1,
    borderColor: Colors.error,
  },
  disabled: {
    opacity: 0.5,
  },
  labelBase: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    letterSpacing: -0.1,
  },
  primaryLabel: {
    color: Colors.textInverse,
  },
  secondaryLabel: {
    color: Colors.textPrimary,
  },
  outlineLabel: {
    color: Colors.textPrimary,
  },
  ghostLabel: {
    color: Colors.textPrimary,
    fontSize: Typography.sizes.callout,
  },
  dangerLabel: {
    color: Colors.textInverse,
  },
});
