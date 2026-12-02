import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

type BannerTone = 'error' | 'success' | 'warning' | 'info';

interface StatusBannerProps {
  message: string | null | undefined;
  tone?: BannerTone;
}

/**
 * Animated inline status banner with semantic Obsidian/emerald/amber/crimson tones.
 */
export function StatusBanner({ message, tone = 'error' }: StatusBannerProps) {
  if (!message) return null;

  const palette =
    tone === 'success'
      ? {
          bg: Colors.successBg,
          border: Colors.successBorder,
          text: Colors.success,
          Icon: CheckCircle2,
        }
      : tone === 'warning'
        ? {
            bg: Colors.warningBg,
            border: Colors.warningBorder,
            text: Colors.warning,
            Icon: AlertTriangle,
          }
        : tone === 'info'
          ? {
              bg: Colors.accentSoft,
              border: Colors.accentBorder,
              text: Colors.textPrimary,
              Icon: Info,
            }
          : {
              bg: Colors.errorBg,
              border: Colors.errorBorder,
              text: Colors.error,
              Icon: AlertCircle,
            };

  const { Icon } = palette;

  return (
    <Animated.View
      entering={FadeInDown.duration(160)}
      exiting={FadeOutUp.duration(120)}
      style={[
        styles.banner,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}>
      <Icon size={18} color={palette.text} strokeWidth={2} style={styles.icon} />
      <View style={styles.textWrap}>
        <Text style={[styles.text, { color: palette.text }]}>{message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: Radii.input,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  icon: {
    marginTop: 1,
  },
  textWrap: {
    flex: 1,
  },
  text: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
  },
});
