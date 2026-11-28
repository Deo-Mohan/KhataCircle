/**
 * KhataCircle — Official Brand Logo & Wordmark
 * Distinctive dual-tone brand emblem:
 * - "Khata" in vibrant crimson red (#DC2626) representing traditional ledger bookkeeping & debit
 * - "Circle" in modern royal blue (#2563EB) representing shared groups, trust & credit
 * Features interlocking dual-tone circulation rings with a minted GOLDEN COIN
 * bearing a dynamic currency symbol configured by the user (₹, $, €, £, ¥, AED, etc.).
 */

import React, { useId } from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import Svg, {
  Path,
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  G,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

export interface KhataCircleEmblemProps {
  size?: number; // Size of the emblem icon
  currencySymbol?: string; // Default '₹'
  style?: ViewStyle;
}

export interface KhataCircleLogoProps {
  size?: number; // Size of the emblem icon
  textSize?: number; // Font size of the "KhataCircle" wordmark
  currencySymbol?: string;
  variant?: 'full' | 'icon' | 'wordmark';
  direction?: 'row' | 'column';
  showTagline?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

/**
 * The standalone SVG emblem: Interlocking dual-tone Khata (Red) & Circle (Blue) rings
 * around a minted lustrous GOLDEN COIN with the embossed Indian Rupee (₹) symbol.
 */
export const KhataCircleEmblem: React.FC<KhataCircleEmblemProps> = ({
  size = 40,
  currencySymbol = '₹',
  style,
}) => {
  const uniqueId = useId().replace(/:/g, '_');
  const redGradId = `khataRedGrad_${uniqueId}`;
  const blueGradId = `circleBlueGrad_${uniqueId}`;
  const goldRimGradId = `goldRimGrad_${uniqueId}`;
  const goldFaceGradId = `goldFaceGrad_${uniqueId}`;
  const sheenGradId = `sheenGrad_${uniqueId}`;

  const resolvedSymbol = (currencySymbol || '₹').trim();
  const isRupee = resolvedSymbol === '₹' || resolvedSymbol === 'INR';
  const isMultiChar = resolvedSymbol.length > 2;
  const fontSize = resolvedSymbol.length === 1 ? 22 : resolvedSymbol.length === 2 ? 16 : 12;

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
        <Defs>
          {/* Khata Crimson Red Gradient */}
          <LinearGradient id={redGradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#F87171" />
            <Stop offset="40%" stopColor="#EF4444" />
            <Stop offset="100%" stopColor="#B91C1C" />
          </LinearGradient>

          {/* Circle Royal Blue Gradient */}
          <LinearGradient id={blueGradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#60A5FA" />
            <Stop offset="50%" stopColor="#2563EB" />
            <Stop offset="100%" stopColor="#1E40AF" />
          </LinearGradient>

          {/* Gold Coin Rim Metallic Gradient (45° angle) */}
          <LinearGradient id={goldRimGradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#FDE68A" />
            <Stop offset="25%" stopColor="#F59E0B" />
            <Stop offset="55%" stopColor="#D97706" />
            <Stop offset="85%" stopColor="#B45309" />
            <Stop offset="100%" stopColor="#78350F" />
          </LinearGradient>

          {/* Gold Coin Minted Face Radial Gradient */}
          <RadialGradient id={goldFaceGradId} cx="44%" cy="40%" r="58%">
            <Stop offset="0%" stopColor="#FFFBEB" />
            <Stop offset="22%" stopColor="#FEF08A" />
            <Stop offset="55%" stopColor="#FBBF24" />
            <Stop offset="85%" stopColor="#F59E0B" />
            <Stop offset="100%" stopColor="#B45309" />
          </RadialGradient>

          {/* Diagonal Coin Luster Sheen */}
          <LinearGradient id={sheenGradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <Stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.1" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
        </Defs>

        {/* Soft background glow */}
        <Circle cx="50" cy="50" r="48" fill="#F8FAFC" />

        {/* 1. Left Arc: KHATA (Red) — represents ledger spine & debit */}
        <Path
          d="M 50 10
             A 40 40 0 0 0 10 50
             A 40 40 0 0 0 50 90
             C 42 90 26 78 26 50
             C 26 22 42 10 50 10 Z"
          fill={`url(#${redGradId})`}
        />

        {/* 2. Right Arc: CIRCLE (Blue) — represents shared loop & credit */}
        <Path
          d="M 50 10
             A 40 40 0 0 1 90 50
             A 40 40 0 0 1 50 90
             C 58 90 74 78 74 50
             C 74 22 58 10 50 10 Z"
          fill={`url(#${blueGradId})`}
        />

        {/* Top Interlocking Overlap Node */}
        <Path
          d="M 44 10 C 47 7 53 7 56 10 C 53 14 47 14 44 10 Z"
          fill="#DC2626"
        />

        {/* Bottom Interlocking Overlap Node */}
        <Path
          d="M 44 90 C 47 93 53 93 56 90 C 53 86 47 86 44 90 Z"
          fill="#1D4ED8"
        />

        {/* ================= GOLDEN COIN STRUCTURE ================= */}
        {/* Coin Drop Shadow (separates coin from circulating arcs) */}
        <Circle cx="50" cy="51.5" r="23.5" fill="#000000" opacity={0.32} />

        {/* Outer Minted Beveled Rim */}
        <Circle cx="50" cy="50" r="23" fill={`url(#${goldRimGradId})`} />
        <Circle cx="50" cy="50" r="23" stroke="#92400E" strokeWidth="0.8" fill="none" />

        {/* Milled Serrated Coin Rim Edge */}
        <Circle
          cx="50"
          cy="50"
          r="21.2"
          stroke="#FEF3C7"
          strokeWidth="0.9"
          strokeDasharray="1.2 1.6"
          opacity={0.9}
          fill="none"
        />
        <Circle cx="50" cy="50" r="20" stroke="#92400E" strokeWidth="0.7" fill="none" />

        {/* Inner Minted Coin Face */}
        <Circle cx="50" cy="50" r="19.5" fill={`url(#${goldFaceGradId})`} />

        {/* Diagonal Light Luster / Sheen */}
        <Path
          d="M 32 46 C 35 34 65 34 68 46 C 63 41 37 41 32 46 Z"
          fill={`url(#${sheenGradId})`}
        />

        {/* ================= DYNAMIC STAMPED CURRENCY SYMBOL ================= */}
        {isRupee ? (
          <G>
            {/* Top embossed highlight */}
            <G transform="translate(0, -0.6)">
              <Rect x="40" y="38" width="20" height="2.5" rx="1" fill="#FEF3C7" opacity={0.8} />
              <Rect x="40" y="43" width="20" height="2.5" rx="1" fill="#FEF3C7" opacity={0.8} />
              <Path
                d="M 45 38 L 45 49 C 48 49 53 49 53 45 C 53 41 48 41 45 41"
                stroke="#FEF3C7"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
                opacity={0.8}
              />
              <Path
                d="M 46 49 L 55 62"
                stroke="#FEF3C7"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity={0.8}
              />
            </G>
            {/* Bottom embossed shadow */}
            <G transform="translate(0, 0.8)">
              <Rect x="40" y="38" width="20" height="2.5" rx="1" fill="#78350F" opacity={0.7} />
              <Rect x="40" y="43" width="20" height="2.5" rx="1" fill="#78350F" opacity={0.7} />
              <Path
                d="M 45 38 L 45 49 C 48 49 53 49 53 45 C 53 41 48 41 45 41"
                stroke="#78350F"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
                opacity={0.7}
              />
              <Path
                d="M 46 49 L 55 62"
                stroke="#78350F"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity={0.7}
              />
            </G>
            {/* Core stamped bronze body */}
            <G>
              <Rect x="40" y="38" width="20" height="2.5" rx="1" fill="#5B2506" />
              <Rect x="40" y="43" width="20" height="2.5" rx="1" fill="#5B2506" />
              <Path
                d="M 45 38 L 45 49 C 48 49 53 49 53 45 C 53 41 48 41 45 41"
                stroke="#5B2506"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M 46 49 L 55 62"
                stroke="#5B2506"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </G>
          </G>
        ) : (
          <G>
            {/* Embossed bottom shadow */}
            <SvgText
              x="50"
              y={isMultiChar ? 53 : 52.2}
              textAnchor="middle"
              alignmentBaseline="central"
              fontSize={fontSize}
              fontWeight="900"
              fill="#78350F"
              opacity={0.7}
            >
              {resolvedSymbol}
            </SvgText>
            {/* Embossed top highlight */}
            <SvgText
              x="49.7"
              y={isMultiChar ? 51.4 : 50.6}
              textAnchor="middle"
              alignmentBaseline="central"
              fontSize={fontSize}
              fontWeight="900"
              fill="#FFFBEB"
              opacity={0.8}
            >
              {resolvedSymbol}
            </SvgText>
            {/* Core stamped bronze text */}
            <SvgText
              x="50"
              y={isMultiChar ? 52 : 51.2}
              textAnchor="middle"
              alignmentBaseline="central"
              fontSize={fontSize}
              fontWeight="900"
              fill="#5B2506"
            >
              {resolvedSymbol}
            </SvgText>
          </G>
        )}

        {/* Dynamic orbital satellite dots */}
        <Circle cx="20" cy="30" r="3" fill="#EF4444" opacity={0.85} />
        <Circle cx="80" cy="70" r="3" fill="#3B82F6" opacity={0.85} />
      </Svg>
    </View>
  );
};

/**
 * Wordmark: "Khata" in RED and "Circle" in BLUE
 */
export const KhataCircleWordmark: React.FC<{
  textSize?: number;
  showTagline?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}> = ({ textSize = 22, showTagline = false, style, textStyle }) => {
  return (
    <View style={[styles.wordmarkContainer, style]}>
      <View style={styles.textRow}>
        <Text style={[styles.khataText, { fontSize: textSize }, textStyle]}>Khata</Text>
        <Text style={[styles.circleText, { fontSize: textSize }, textStyle]}>Circle</Text>
      </View>
      {showTagline && (
        <Text style={[styles.tagline, { fontSize: Math.max(10, Math.round(textSize * 0.45)) }]}>
          Hisaab Barabar • Shared Circles
        </Text>
      )}
    </View>
  );
};

/**
 * Complete Logo (Emblem + Wordmark)
 */
export const KhataCircleLogo: React.FC<KhataCircleLogoProps> = ({
  size = 36,
  textSize,
  currencySymbol,
  variant = 'full',
  direction = 'row',
  showTagline = false,
  style,
  textStyle,
}) => {
  const calculatedTextSize = textSize || (direction === 'row' ? Math.round(size * 0.6) : Math.round(size * 0.45));

  if (variant === 'icon') {
    return <KhataCircleEmblem size={size} currencySymbol={currencySymbol} style={style} />;
  }

  if (variant === 'wordmark') {
    return (
      <KhataCircleWordmark
        textSize={calculatedTextSize}
        showTagline={showTagline}
        style={style}
        textStyle={textStyle}
      />
    );
  }

  return (
    <View
      style={[
        styles.container,
        direction === 'row' ? styles.rowLayout : styles.columnLayout,
        style,
      ]}
    >
      <KhataCircleEmblem size={size} currencySymbol={currencySymbol} />
      <KhataCircleWordmark
        textSize={calculatedTextSize}
        showTagline={showTagline}
        style={direction === 'row' ? styles.rowWordmark : styles.columnWordmark}
        textStyle={textStyle}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  columnLayout: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  wordmarkContainer: {
    justifyContent: 'center',
  },
  textRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowWordmark: {
    marginLeft: 10,
  },
  columnWordmark: {
    marginTop: 8,
    alignItems: 'center',
  },
  khataText: {
    color: '#DC2626', // Vibrant Crimson Red
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  circleText: {
    color: '#2563EB', // Royal Blue
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  tagline: {
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: 0.3,
  },
});
