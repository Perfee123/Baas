import React, { useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

type PatternTone = 'light' | 'accent' | 'ink';

interface GeometricPatternProps {
  tone?: PatternTone;
  variant?: 'editorial' | 'rings' | 'grid';
  style?: StyleProp<ViewStyle>;
}

const PALETTES: Record<
  PatternTone,
  {
    wave1Start: string;
    wave1End: string;
    wave2Start: string;
    wave2End: string;
    glow: string;
    stroke: string;
  }
> = {
  light: {
    wave1Start: 'rgba(37, 99, 235, 0.12)',
    wave1End: 'rgba(14, 165, 233, 0.03)',
    wave2Start: 'rgba(30, 64, 175, 0.09)',
    wave2End: 'rgba(59, 130, 246, 0.01)',
    glow: 'rgba(37, 99, 235, 0.14)',
    stroke: 'rgba(37, 99, 235, 0.16)',
  },
  accent: {
    wave1Start: 'rgba(255, 255, 255, 0.18)',
    wave1End: 'rgba(255, 255, 255, 0.02)',
    wave2Start: 'rgba(147, 197, 253, 0.22)',
    wave2End: 'rgba(255, 255, 255, 0.01)',
    glow: 'rgba(255, 255, 255, 0.18)',
    stroke: 'rgba(255, 255, 255, 0.22)',
  },
  ink: {
    wave1Start: 'rgba(11, 19, 36, 0.08)',
    wave1End: 'rgba(30, 64, 175, 0.01)',
    wave2Start: 'rgba(15, 118, 110, 0.06)',
    wave2End: 'rgba(11, 19, 36, 0.01)',
    glow: 'rgba(30, 64, 175, 0.08)',
    stroke: 'rgba(11, 19, 36, 0.10)',
  },
};

export function GeometricPattern({
  tone = 'light',
  variant = 'editorial',
  style,
}: GeometricPatternProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const palette = PALETTES[tone];

  const svgWidth = measured?.width && measured.width > 0 ? measured.width : windowWidth;
  const svgHeight = measured?.height && measured.height > 0 ? measured.height : 220;

  return (
    <View
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setMeasured({ width, height });
        }
      }}
      style={[styles.root, style]}>
      <Svg
        width={svgWidth}
        height={svgHeight}
        viewBox="0 0 360 220"
        preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`waveGrad1-${tone}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={palette.wave1Start} />
            <Stop offset="100%" stopColor={palette.wave1End} />
          </LinearGradient>
          <LinearGradient id={`waveGrad2-${tone}`} x1="1" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={palette.wave2Start} />
            <Stop offset="100%" stopColor={palette.wave2End} />
          </LinearGradient>
          <RadialGradient id={`softGlow-${tone}`} cx="82%" cy="22%" r="55%">
            <Stop offset="0%" stopColor={palette.glow} />
            <Stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="360" height="220" fill={`url(#softGlow-${tone})`} />

        {variant === 'rings' ? (
          <>
            <Path
              d="M 0 138 C 92 98, 198 176, 360 118 L 360 220 L 0 220 Z"
              fill={`url(#waveGrad1-${tone})`}
            />
            <Circle cx="300" cy="44" r="78" stroke={palette.stroke} strokeWidth="1.2" fill="none" />
            <Circle cx="300" cy="44" r="48" stroke={palette.stroke} strokeWidth="1" fill="none" />
          </>
        ) : (
          <>
            {/* Flowing layered wave silhouettes + soft ambient crest */}
            <Path
              d="M 0 124 C 84 88, 176 164, 274 126 C 314 110, 342 114, 360 122 L 360 220 L 0 220 Z"
              fill={`url(#waveGrad1-${tone})`}
            />
            <Path
              d="M 0 156 C 102 186, 212 118, 360 154 L 360 220 L 0 220 Z"
              fill={`url(#waveGrad2-${tone})`}
            />
            <Path
              d="M 0 124 C 84 88, 176 164, 274 126 C 314 110, 342 114, 360 122"
              stroke={palette.stroke}
              strokeWidth="1.25"
              fill="none"
            />
            <Circle cx="52" cy="48" r="46" fill={palette.wave2End} />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
});
