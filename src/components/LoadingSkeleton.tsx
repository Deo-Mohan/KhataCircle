/**
 * KhataCircle — Loading Skeleton Placeholders
 * Animated shimmer-like bars that match Personal Khata & Groups layouts
 * to eliminate jarring layout jumps during loading and tab transitions.
 */

import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, DimensionValue } from 'react-native';
import { theme, ThemeMode, getThemePalette } from '../utils/theme';

function usePulseOpacity(): Animated.Value {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 680,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.42,
          duration: 680,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [opacity]);

  return opacity;
}

interface SkeletonBlockProps {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  opacity: Animated.Value;
  themeMode?: ThemeMode;
  style?: object;
}

const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  width,
  height,
  borderRadius = 6,
  opacity,
  themeMode = 'light',
  style,
}) => {
  const palette = getThemePalette(themeMode);
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: themeMode === 'dark' ? '#1F2937' : palette.surface2,
          opacity,
        },
        style,
      ]}
    />
  );
};

export const LoadingSkeleton: React.FC<{
  count?: number;
  isDarkMode?: boolean;
  themeMode?: ThemeMode;
}> = ({ count = 4, isDarkMode = false, themeMode }) => {
  const resolvedMode: ThemeMode = themeMode || (isDarkMode ? 'dark' : 'light');
  const palette = getThemePalette(resolvedMode);
  const pulse = usePulseOpacity();
  const cardBg = palette.surface1;
  const cardBorder = palette.borderSubtle;

  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}
        >
          <SkeletonBlock
            width={44}
            height={44}
            borderRadius={22}
            opacity={pulse}
            themeMode={resolvedMode}
            style={{ marginRight: 12 }}
          />
          <View style={styles.textColumn}>
            <SkeletonBlock width="58%" height={15} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width="38%" height={11} opacity={pulse} themeMode={resolvedMode} />
          </View>
          <View style={styles.amountCol}>
            <SkeletonBlock width={68} height={16} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={54} height={11} borderRadius={4} opacity={pulse} themeMode={resolvedMode} />
          </View>
        </View>
      ))}
    </View>
  );
};

export const PersonalKhataSkeleton: React.FC<{
  count?: number;
  isDarkMode?: boolean;
  themeMode?: ThemeMode;
}> = ({ count = 4, isDarkMode = false, themeMode }) => {
  const resolvedMode: ThemeMode = themeMode || (isDarkMode ? 'dark' : 'light');
  const palette = getThemePalette(resolvedMode);
  const pulse = usePulseOpacity();
  const cardBg = palette.surface1;
  const cardBorder = palette.borderSubtle;

  return (
    <View style={[styles.screenWrap, { backgroundColor: palette.canvas }]}>
      {/* Hero Net Position Card Skeleton */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: cardBg, borderColor: cardBorder },
        ]}
      >
        <View style={styles.rowBetween}>
          <SkeletonBlock width={96} height={12} opacity={pulse} themeMode={resolvedMode} />
          <SkeletonBlock width={110} height={22} borderRadius={11} opacity={pulse} themeMode={resolvedMode} />
        </View>

        <SkeletonBlock
          width="54%"
          height={34}
          borderRadius={8}
          opacity={pulse}
          themeMode={resolvedMode}
          style={{ marginTop: 12, marginBottom: 18 }}
        />

        <View
          style={[
            styles.splitRow,
            { borderTopColor: palette.surface2 },
          ]}
        >
          <View style={styles.metricCol}>
            <SkeletonBlock width={90} height={11} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={104} height={18} opacity={pulse} themeMode={resolvedMode} />
          </View>
          <View
            style={[
              styles.verticalDivider,
              { backgroundColor: palette.borderSubtle },
            ]}
          />
          <View style={styles.metricCol}>
            <SkeletonBlock width={82} height={11} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={96} height={18} opacity={pulse} themeMode={resolvedMode} />
          </View>
        </View>
      </View>

      {/* Search Bar & Chips Skeleton */}
      <SkeletonBlock
        width="100%"
        height={44}
        borderRadius={12}
        opacity={pulse}
        themeMode={resolvedMode}
        style={{ marginBottom: 10 }}
      />
      <View style={styles.chipsRow}>
        {[64, 72, 56, 74].map((w, i) => (
          <SkeletonBlock
            key={i}
            width={w}
            height={28}
            borderRadius={14}
            opacity={pulse}
            themeMode={resolvedMode}
          />
        ))}
      </View>

      {/* Section Title Skeleton */}
      <View style={[styles.rowBetween, { marginTop: 6, marginBottom: 10 }]}>
        <SkeletonBlock width={130} height={12} opacity={pulse} themeMode={resolvedMode} />
        <SkeletonBlock width={52} height={12} opacity={pulse} themeMode={resolvedMode} />
      </View>

      {/* Customer Rows Skeleton */}
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}
        >
          <SkeletonBlock
            width={42}
            height={42}
            borderRadius={21}
            opacity={pulse}
            themeMode={resolvedMode}
            style={{ marginRight: 12 }}
          />
          <View style={styles.textColumn}>
            <SkeletonBlock width="55%" height={15} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width="36%" height={11} opacity={pulse} themeMode={resolvedMode} />
          </View>
          <View style={styles.amountCol}>
            <SkeletonBlock width={72} height={16} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={58} height={12} borderRadius={4} opacity={pulse} themeMode={resolvedMode} />
          </View>
        </View>
      ))}
    </View>
  );
};

export const GroupListSkeleton: React.FC<{
  count?: number;
  isDarkMode?: boolean;
  themeMode?: ThemeMode;
}> = ({ count = 4, isDarkMode = false, themeMode }) => {
  const resolvedMode: ThemeMode = themeMode || (isDarkMode ? 'dark' : 'light');
  const palette = getThemePalette(resolvedMode);
  const pulse = usePulseOpacity();
  const cardBg = palette.surface1;
  const cardBorder = palette.borderSubtle;

  return (
    <View style={[styles.screenWrap, { backgroundColor: palette.canvas }]}>
      {/* Header Row Skeleton */}
      <View style={[styles.rowBetween, { marginBottom: 14 }]}>
        <View style={{ gap: 6 }}>
          <SkeletonBlock width={136} height={20} opacity={pulse} themeMode={resolvedMode} />
          <SkeletonBlock width={164} height={12} opacity={pulse} themeMode={resolvedMode} />
        </View>
        <SkeletonBlock width={98} height={32} borderRadius={12} opacity={pulse} themeMode={resolvedMode} />
      </View>

      {/* Groups Summary Strip Skeleton */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: cardBg, borderColor: cardBorder, paddingVertical: 14 },
        ]}
      >
        <View style={styles.splitRowNoBorder}>
          <View style={styles.metricCol}>
            <SkeletonBlock width={94} height={11} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={48} height={24} opacity={pulse} themeMode={resolvedMode} />
          </View>
          <View
            style={[
              styles.verticalDivider,
              { backgroundColor: palette.borderSubtle },
            ]}
          />
          <View style={styles.metricCol}>
            <SkeletonBlock width={118} height={11} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={112} height={24} opacity={pulse} themeMode={resolvedMode} />
          </View>
        </View>
      </View>

      {/* Group Cards Skeleton */}
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}
        >
          <SkeletonBlock
            width={44}
            height={44}
            borderRadius={22}
            opacity={pulse}
            themeMode={resolvedMode}
            style={{ marginRight: 12 }}
          />
          <View style={styles.textColumn}>
            <SkeletonBlock width="62%" height={15} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width="45%" height={11} opacity={pulse} themeMode={resolvedMode} />
          </View>
          <View style={styles.amountCol}>
            <SkeletonBlock width={66} height={15} opacity={pulse} themeMode={resolvedMode} />
            <SkeletonBlock width={44} height={10} opacity={pulse} themeMode={resolvedMode} />
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
  },
  screenWrap: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: theme.colors.light.canvas,
  },
  screenWrapDark: {
    backgroundColor: '#090D16',
  },
  heroCard: {
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 14,
    borderTopWidth: 1,
  },
  splitRowNoBorder: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCol: {
    flex: 1,
    gap: 8,
  },
  verticalDivider: {
    width: 1,
    height: 36,
    marginHorizontal: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  textColumn: {
    flex: 1,
    gap: 8,
  },
  amountCol: {
    alignItems: 'flex-end',
    gap: 6,
    marginLeft: 8,
  },
});
