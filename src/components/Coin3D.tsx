/**
 * KhataCircle — 3D Coin Illustration Component
 * Renders the compressed 256x256 RGBA 3D coin PNG asset with a lightweight,
 * GPU-accelerated CSS keyframe float on web and native-driver Animated loop on mobile.
 */

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, ImageStyle, Platform, StyleProp } from 'react-native';

const COIN_3D_ASSET = require('../../assets/coin-3d.png');

const WEB_STYLE_ID = 'kc-coin3d-keyframes';

function ensureWebCoinKeyframes(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById(WEB_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = WEB_STYLE_ID;
  styleEl.textContent = `
    @keyframes kcCoinFloat {
      0%, 100% {
        transform: translate3d(0, 0px, 0) rotate(-2deg) scale(1);
      }
      50% {
        transform: translate3d(0, -6px, 0) rotate(2deg) scale(1.03);
      }
    }
    .kc-coin-3d-float {
      will-change: transform;
      animation: kcCoinFloat 3.2s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .kc-coin-3d-float {
        animation: none;
      }
    }
  `;
  document.head.appendChild(styleEl);
}

interface Coin3DProps {
  size?: number;
  animated?: boolean;
  style?: StyleProp<ImageStyle>;
}

export const Coin3D: React.FC<Coin3DProps> = ({ size = 64, animated = true, style }) => {
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animated) return;
    if (Platform.OS === 'web') {
      ensureWebCoinKeyframes();
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, floatAnim]);

  if (Platform.OS === 'web') {
    const webProps = animated ? ({ className: 'kc-coin-3d-float' } as Record<string, unknown>) : {};
    return (
      <Image
        source={COIN_3D_ASSET}
        style={[{ width: size, height: size }, style]}
        resizeMode="contain"
        accessibilityLabel="3D gold coin illustration"
        {...webProps}
      />
    );
  }

  const translateY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });
  const scale = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.03],
  });

  return (
    <Animated.Image
      source={COIN_3D_ASSET}
      style={[
        { width: size, height: size },
        animated && { transform: [{ translateY }, { scale }] },
        style,
      ]}
      resizeMode="contain"
      accessibilityLabel="3D gold coin illustration"
    />
  );
};
