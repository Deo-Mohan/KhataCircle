/**
 * KhataCircle — Bank Capital Empty State Animation
 * Renders `assets/bank-capital.json` via `lottie-web` on Web with automatic Dark Mode
 * palette adaptation, and a lightweight SVG + Animated fallback on native platforms.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { getCurrencySymbol } from '../utils/money';

const BANK_CAPITAL_JSON = require('../../assets/bank-capital.json');

interface BankCapitalAnimationProps {
  size?: number;
  style?: StyleProp<ViewStyle>;
}

const DARK_INK: [number, number, number, number] = [0.886, 0.91, 0.941, 1]; // #E2E8F0
const DARK_SURFACE: [number, number, number, number] = [0.118, 0.161, 0.231, 1]; // #1E293B
const DARK_ACCENT: [number, number, number, number] = [0.506, 0.549, 0.973, 1]; // #818CF8

function isNearBlack(c: number[]): boolean {
  const [r, g, b] = c;
  return r !== undefined && g !== undefined && b !== undefined && r < 0.05 && g < 0.05 && b < 0.05;
}

function isNearWhite(c: number[]): boolean {
  const [r, g, b] = c;
  return r !== undefined && g !== undefined && b !== undefined && r > 0.95 && g > 0.95 && b > 0.95;
}

function isBrandPurple(c: number[]): boolean {
  const [r, g, b] = c;
  return r !== undefined && g !== undefined && b !== undefined && r > 0.15 && r < 0.3 && g < 0.15 && b > 0.9;
}

function recolorNodeForDarkMode(node: unknown): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      recolorNodeForDarkMode(node[i]);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  if ((obj.ty === 'st' || obj.ty === 'fl') && obj.c && typeof obj.c === 'object') {
    const colorProp = obj.c as Record<string, unknown>;
    if (Array.isArray(colorProp.k) && typeof colorProp.k[0] === 'number') {
      const k = colorProp.k as number[];
      if (isNearBlack(k)) {
        colorProp.k = [...DARK_INK];
      } else if (isNearWhite(k)) {
        colorProp.k = [...DARK_SURFACE];
      } else if (isBrandPurple(k)) {
        colorProp.k = [...DARK_ACCENT];
      }
    }
  }

  for (const [, val] of Object.entries(obj)) {
    if (val && typeof val === 'object') {
      recolorNodeForDarkMode(val);
    }
  }
}

function cloneAndThemeAnimation(isDark: boolean): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(BANK_CAPITAL_JSON)) as Record<string, unknown>;
  if (isDark) {
    recolorNodeForDarkMode(cloned);
  }
  return cloned;
}

export const BankCapitalAnimation: React.FC<BankCapitalAnimationProps> = ({
  size = 132,
  style,
}) => {
  const { isDarkMode, colors } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const floatAnim = useRef(new Animated.Value(0)).current;
  const [lottieReady, setLottieReady] = useState(false);

  const themedAnimationData = useMemo(() => cloneAndThemeAnimation(isDarkMode), [isDarkMode]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const container = containerRef.current;
    if (!container) return;

    let animItem: { destroy: () => void } | null = null;
    let cancelled = false;
    setLottieReady(false);

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('lottie-web/build/player/cjs/lottie_svg.min.js') as {
        default?: { loadAnimation: (params: Record<string, unknown>) => { destroy: () => void } };
        loadAnimation?: (params: Record<string, unknown>) => { destroy: () => void };
      };
      const lottie = mod?.default ?? mod;
      if (!cancelled && lottie && typeof lottie.loadAnimation === 'function') {
        container.innerHTML = '';
        animItem = lottie.loadAnimation({
          container,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: themedAnimationData,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
          },
        });
        if (container.querySelector('svg')) {
          setLottieReady(true);
        }
      }
    } catch {
      setLottieReady(false);
    }

    return () => {
      cancelled = true;
      animItem?.destroy();
    };
  }, [themedAnimationData]);

  useEffect(() => {
    if (Platform.OS === 'web' && lottieReady) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, lottieReady]);

  const translateY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -5],
  });

  const strokeColor = isDarkMode ? '#E2E8F0' : '#0F172A';
  const fillSurface = isDarkMode ? '#1E293B' : '#FFFFFF';
  const accentColor = colors.brandPrimary;

  const fallbackSvg = (
    <Animated.View
      style={[{ width: size, height: size, transform: [{ translateY }] }]}
      accessibilityLabel="Bank capital illustration"
    >
      <Svg width={size} height={size} viewBox="0 0 160 160">
        {/* Pediment Roof */}
        <Path
          d="M28 60 L80 30 L132 60 Z"
          fill={fillSurface}
          stroke={strokeColor}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <Circle cx={80} cy={47} r={7} fill={accentColor} />
        {/* Columns */}
        <Rect x={40} y={64} width={10} height={48} rx={2} fill={fillSurface} stroke={strokeColor} strokeWidth={2.5} />
        <Rect x={63} y={64} width={10} height={48} rx={2} fill={fillSurface} stroke={strokeColor} strokeWidth={2.5} />
        <Rect x={87} y={64} width={10} height={48} rx={2} fill={fillSurface} stroke={strokeColor} strokeWidth={2.5} />
        <Rect x={110} y={64} width={10} height={48} rx={2} fill={fillSurface} stroke={strokeColor} strokeWidth={2.5} />
        {/* Base */}
        <Rect x={30} y={114} width={100} height={10} rx={2} fill={fillSurface} stroke={strokeColor} strokeWidth={2.5} />
        {/* Floating Coin */}
        <Circle cx={125} cy={104} r={14} fill={accentColor} stroke={strokeColor} strokeWidth={2.5} />
        <SvgText x={125} y={109} fontSize={14} fontWeight="bold" fill="#FFFFFF" textAnchor="middle">
          {getCurrencySymbol()}
        </SvgText>
        {/* Ground */}
        <Line x1={18} y1={128} x2={142} y2={128} stroke={strokeColor} strokeWidth={2.5} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );

  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          { width: size, height: size, alignItems: 'center', justifyContent: 'center', position: 'relative' },
          style,
        ]}
      >
        {!lottieReady ? fallbackSvg : null}
        {React.createElement('div', {
          ref: containerRef,
          style: {
            width: size,
            height: size,
            display: lottieReady ? 'block' : 'none',
          },
          'aria-label': 'Bank capital animation',
        })}
      </View>
    );
  }

  return <View style={style}>{fallbackSvg}</View>;
};
