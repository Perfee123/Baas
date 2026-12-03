import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MapPin, Navigation } from 'lucide-react-native';
import { COLOMBO_REGION, Colors, Radii, Spacing, Typography } from '@/constants/theme';

interface HomeMapProps {
  address?: string | null;
  latitude?: number;
  longitude?: number;
  onPress?: () => void;
  onSelectCoordinate?: (lat: number, lng: number) => void;
  height?: number;
  interactive?: boolean;
  showAddressChip?: boolean;
}

export function HomeMap({
  address,
  latitude = COLOMBO_REGION.latitude,
  longitude = COLOMBO_REGION.longitude,
  onPress,
  onSelectCoordinate,
  height = 180,
  interactive = false,
  showAddressChip = true,
}: HomeMapProps) {
  return (
    <Pressable
      onPress={() => {
        if (interactive && onSelectCoordinate) {
          onSelectCoordinate(latitude, longitude);
        } else {
          onPress?.();
        }
      }}
      style={[styles.wrap, { height }]}>
      <View style={styles.webFallback}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={[styles.gridLine, { top: 18 + i * 28 }]} />
        ))}
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={`v-${i}`} style={[styles.gridCol, { left: 24 + i * 42 }]} />
        ))}
        <View style={styles.pin}>
          <MapPin size={24} color={Colors.primaryBright} fill={Colors.surfaceTint} />
        </View>
      </View>
      {showAddressChip ? (
        <View style={styles.overlay}>
          <View style={styles.chip}>
            <Navigation size={13} color={Colors.primaryBright} />
            <Text numberOfLines={1} style={styles.chipText}>
              {address ?? 'Colombo, Sri Lanka'}
            </Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radii.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceTint,
  },
  webFallback: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.surfaceTint,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(30, 64, 175, 0.12)',
  },
  gridCol: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(30, 64, 175, 0.08)',
  },
  pin: {
    position: 'absolute',
    top: '40%',
    left: '47%',
  },
  overlay: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    bottom: Spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: Colors.background,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
});
