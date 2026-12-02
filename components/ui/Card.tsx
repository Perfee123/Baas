import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { Colors, Radii, Spacing } from '@/constants/theme';

type CardSurface = 'primary' | 'secondary';

interface CardProps extends ViewProps {
  surface?: CardSurface;
  radius?: 'md' | 'lg';
  padding?: 'none' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

/**
 * Minimal Obsidian bordered surface container.
 */
export function Card({
  surface = 'primary',
  radius = 'md',
  padding = 'lg',
  style,
  children,
  ...rest
}: CardProps) {
  return (
    <View
      {...rest}
      style={[
        styles.base,
        surface === 'secondary' ? styles.secondary : styles.primary,
        radius === 'lg' ? styles.radiusLg : styles.radiusMd,
        padding === 'none'
          ? styles.paddingNone
          : padding === 'md'
            ? styles.paddingMd
            : styles.paddingLg,
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  primary: {
    backgroundColor: Colors.background,
  },
  secondary: {
    backgroundColor: Colors.surfaceSecondary,
  },
  radiusMd: {
    borderRadius: Radii.card,
  },
  radiusLg: {
    borderRadius: Radii.cardLg,
  },
  paddingNone: {
    padding: 0,
  },
  paddingMd: {
    padding: Spacing.md,
  },
  paddingLg: {
    padding: Spacing.lg,
  },
});
