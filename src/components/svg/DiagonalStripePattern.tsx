/**
 * KhataCircle — Diagonal Mint Stripe Background Pattern
 * Based on repeating-linear-gradient(45deg, #92c9b1, #92c9b1 20px, #b3e0d2 20px, #b3e0d2 40px),
 * with automatic Dark Mode opacity adaptation and SVG <Pattern> fallback on native.
 */

import React, { useId } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { useApp } from '../../context/AppContext';

interface DiagonalStripePatternProps {
  opacity?: number;
  style?: ViewStyle;
}

export const DiagonalStripePattern: React.FC<DiagonalStripePatternProps> = ({
  opacity,
  style,
}) => {
  const { isDarkMode } = useApp();
  const patternId = useId().replace(/:/g, '_');

  const resolvedOpacity = opacity ?? (isDarkMode ? 0.08 : 0.22);
  const colorA = '#92c9b1';
  const colorB = '#b3e0d2';

  if (Platform.OS === 'web') {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { opacity: resolvedOpacity, overflow: 'hidden' },
          style,
        ]}
      >
        {React.createElement('div', {
          style: {
            width: '100%',
            height: '100%',
            background: `repeating-linear-gradient(45deg, ${colorA}, ${colorA} 20px, ${colorB} 20px, ${colorB} 40px)`,
          },
        })}
      </View>
    );
  }

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { opacity: resolvedOpacity, overflow: 'hidden' },
        style,
      ]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern
            id={patternId}
            width={40}
            height={40}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <Rect x={0} y={0} width={20} height={40} fill={colorA} />
            <Rect x={20} y={0} width={20} height={40} fill={colorB} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${patternId})`} />
      </Svg>
    </View>
  );
};
