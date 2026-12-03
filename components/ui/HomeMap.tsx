import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import { Navigation } from 'lucide-react-native';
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
  const region = {
    latitude,
    longitude,
    latitudeDelta: 0.025,
    longitudeDelta: 0.025,
  };

  const handleMapPress = (e: MapPressEvent) => {
    if (!interactive) {
      onPress?.();
      return;
    }
    const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
    onSelectCoordinate?.(lat, lng);
  };

  return (
    <Pressable
      onPress={interactive ? undefined : onPress}
      style={[styles.wrap, { height }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        region={region}
        pointerEvents={interactive ? 'auto' : 'none'}
        onPress={handleMapPress}
        liteMode={!interactive}>
        <Marker
          coordinate={{ latitude, longitude }}
          draggable={interactive}
          onDragEnd={(e) => {
            const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
            onSelectCoordinate?.(lat, lng);
          }}
          title="Selected location"
          description={address ?? 'Colombo, Sri Lanka'}
        />
      </MapView>
      {showAddressChip ? (
        <View pointerEvents="none" style={styles.overlay}>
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
