import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '@/constants/theme';

interface BaasLogoProps {
  size?: number;
}

/**
 * Official බාස් mark framed inside a soft concentric halo with layered wave accents.
 */
export function BaasLogo({ size = 72 }: BaasLogoProps) {
  const outerSize = size + 28;
  const midSize = size + 14;
  const radius = Math.round(size * 0.3);

  return (
    <View
      style={[
        styles.outerHalo,
        {
          width: outerSize,
          height: outerSize,
          borderRadius: Math.round(outerSize * 0.36),
        },
      ]}>
      <Svg
        width={outerSize}
        height={outerSize}
        viewBox="0 0 100 100"
        style={StyleSheet.absoluteFill}
        pointerEvents="none">
        <Path
          d="M-8 68 C 18 52, 42 84, 72 64 C 86 55, 98 60, 108 66"
          stroke="rgba(17, 24, 39, 0.08)"
          strokeWidth="2.5"
          fill="none"
        />
        <Path
          d="M-6 80 C 22 65, 48 92, 78 75 C 90 68, 98 72, 108 77"
          stroke="rgba(17, 24, 39, 0.05)"
          strokeWidth="2"
          fill="none"
        />
      </Svg>

      <View
        style={[
          styles.midRing,
          {
            width: midSize,
            height: midSize,
            borderRadius: Math.round(midSize * 0.33),
          },
        ]}>
        <View
          style={[
            styles.innerTile,
            {
              width: size,
              height: size,
              borderRadius: radius,
            },
          ]}>
          <Image
            source={require('../../assets/images/baas-logo.jpg')}
            style={[
              styles.image,
              {
                width: size - 10,
                height: size - 10,
                borderRadius: Math.max(8, radius - 4),
              },
            ]}
            resizeMode="contain"
            accessibilityLabel="බාස් logo"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerHalo: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  midRing: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerTile: {
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  image: {
    backgroundColor: Colors.background,
  },
});
