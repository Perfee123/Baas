import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

interface BaasLogoProps {
  size?: number;
}

/**
 * Official බාස් logo rendered framelessly (zero border, frame, or box)
 * over a soft radial glow that blends smoothly into the patterned header.
 */
export function BaasLogo({ size = 84 }: BaasLogoProps) {
  const glowSize = Math.round(size * 1.45);
  const logoSize = Math.round(size * 0.72);
  const wrapHeight = Math.max(logoSize + 16, 68);

  return (
    <View
      style={[styles.wrap, { width: glowSize, height: wrapHeight }]}
      accessible
      accessibilityLabel="බාස් logo">
      <Svg
        width={glowSize}
        height={wrapHeight}
        viewBox="0 0 140 90"
        style={StyleSheet.absoluteFill}
        pointerEvents="none">
        <Defs>
          <RadialGradient id="logoGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <Stop offset="62%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="140" height="90" fill="url(#logoGlow)" />
      </Svg>

      <View
        style={{
          width: logoSize,
          height: logoSize,
          borderRadius: Math.round(logoSize * 0.26),
          overflow: 'hidden',
        }}>
        <Image
          source={require('../../assets/images/baas-logo.jpg')}
          style={{
            width: '100%',
            height: '100%',
          }}
          resizeMode="cover"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
