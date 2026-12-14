/**
 * KhataCircle — Gliding Segmented Tab Control
 * Highlights the active tab with a smooth gliding pill that measures each button's
 * x (offsetLeft) and width (offsetWidth) and animates over 400ms with cubic-bezier(0.65, 0, 0.35, 1),
 * crossfading the active label color as the pill arrives.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  LayoutChangeEvent,
} from 'react-native';
import { theme, ThemeMode, getThemePalette } from '../utils/theme';

export interface GlidingTabItem {
  key: string;
  label: string;
  renderIcon?: (color: string) => React.ReactNode;
}

interface GlidingTabsProps {
  tabs: GlidingTabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  isDarkMode?: boolean;
  themeMode?: ThemeMode;
}

interface TabLayout {
  x: number;
  width: number;
}

const GLIDE_DURATION_MS = 400;
const GLIDE_EASING = Easing.bezier(0.65, 0, 0.35, 1);

export const GlidingTabs: React.FC<GlidingTabsProps> = ({
  tabs,
  activeKey,
  onChange,
  isDarkMode = false,
  themeMode,
}) => {
  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.key === activeKey)
  );

  const [layouts, setLayouts] = useState<Record<number, TabLayout>>({});
  const hasInitializedRef = useRef(false);

  const pillTranslateX = useRef(new Animated.Value(0)).current;
  const tabFocusAnims = useRef<Animated.Value[]>(tabs.map((_, idx) => new Animated.Value(idx === activeIndex ? 1 : 0))).current;

  // Keep animation array synced if tab count changes
  if (tabFocusAnims.length !== tabs.length) {
    while (tabFocusAnims.length < tabs.length) {
      tabFocusAnims.push(new Animated.Value(0));
    }
  }

  useEffect(() => {
    const target = layouts[activeIndex];
    if (!target) return;

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      pillTranslateX.setValue(target.x);
      tabs.forEach((_, idx) => {
        tabFocusAnims[idx]?.setValue(idx === activeIndex ? 1 : 0);
      });
      return;
    }

    Animated.timing(pillTranslateX, {
      toValue: target.x,
      duration: GLIDE_DURATION_MS,
      easing: GLIDE_EASING,
      useNativeDriver: true,
    }).start();

    Animated.parallel(
      tabs.map((_, idx) =>
        Animated.timing(tabFocusAnims[idx]!, {
          toValue: idx === activeIndex ? 1 : 0,
          duration: GLIDE_DURATION_MS,
          easing: GLIDE_EASING,
          useNativeDriver: false,
        })
      )
    ).start();
  }, [activeIndex, layouts, pillTranslateX, tabs, tabFocusAnims]);

  const handleTabLayout = (index: number) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((prev) => {
      const existing = prev[index];
      if (existing && Math.abs(existing.x - x) < 0.5 && Math.abs(existing.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [index]: { x, width } };
    });
  };

  const resolvedMode: ThemeMode = themeMode || (isDarkMode ? 'dark' : 'light');
  const palette = getThemePalette(resolvedMode);
  const inactiveColor = resolvedMode === 'dark' || resolvedMode === 'dim' ? palette.inkSecondary : palette.inkSecondary;
  const activeColor = resolvedMode === 'walnut' ? palette.canvas : resolvedMode === 'dim' ? palette.inkPrimary : '#FFFFFF';
  const activePillColor =
    resolvedMode === 'dark'
      ? '#4F46E5'
      : resolvedMode === 'dim'
      ? palette.brandPrimary
      : resolvedMode === 'pastel'
      ? palette.brandPrimary
      : resolvedMode === 'walnut'
      ? palette.brandPrimary
      : palette.inkPrimary;
  const hasMeasuredActive = Boolean(layouts[activeIndex]);

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: resolvedMode === 'pastel' ? '#EDE9FE' : palette.surface1,
          borderColor:
            resolvedMode === 'dark'
              ? '#374151'
              : resolvedMode === 'pastel'
              ? '#A5B4FC'
              : palette.borderBold,
        },
      ]}
    >
      {/* Sliding Highlighted Pill (runs transform on native UI thread) */}
      {hasMeasuredActive && layouts[activeIndex] && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glidingPill,
            {
              left: 0,
              width: layouts[activeIndex]!.width,
              backgroundColor: activePillColor,
              transform: [{ translateX: pillTranslateX }],
            },
          ]}
        />
      )}

      {tabs.map((tab, idx) => {
        const isActive = idx === activeIndex;
        const anim = tabFocusAnims[idx]!;
        const textColor = anim.interpolate({
          inputRange: [0, 1],
          outputRange: [inactiveColor, activeColor],
        });

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabButton}
            onLayout={handleTabLayout(idx)}
            onPress={() => onChange(tab.key)}
            activeOpacity={0.85}
          >
            <View style={styles.tabContentRow}>
              {tab.renderIcon ? tab.renderIcon(isActive ? activeColor : inactiveColor) : null}
              <Animated.Text
                style={[styles.tabLabel, { color: textColor }]}
                numberOfLines={1}
              >
                {tab.label}
              </Animated.Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    position: 'relative',
    flexDirection: 'row',
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    ...theme.brutal.border,
    padding: 3,
    gap: 6,
    overflow: 'hidden',
  },
  trackDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  glidingPill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    borderRadius: theme.radius.sm,
    zIndex: 1,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  tabContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabLabel: {
    fontSize: 12,
    fontFamily: theme.typography.fonts.bodyBold,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
