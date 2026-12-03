/**
 * KhataCircle — Springy Accordion Panel
 * Animates maxHeight (0 -> measured content height) with cubic-bezier(0.16, 1, 0.3, 1) over 450ms
 * and rotates the chevron 180deg with a springy cubic-bezier(0.34, 1.56, 0.64, 1) over 350ms.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  ViewStyle,
} from 'react-native';
import { useApp } from '../context/AppContext';

interface AccordionItemProps {
  title: string;
  headerRight?: React.ReactNode;
  defaultOpen?: boolean;
  isActiveCard?: boolean;
  isDarkMode?: boolean;
  containerStyle?: ViewStyle;
  children: React.ReactNode;
}

const HEIGHT_EASING = Easing.bezier(0.16, 1, 0.3, 1);
const CHEVRON_EASING = Easing.bezier(0.34, 1.56, 0.64, 1);

export const AccordionItem: React.FC<AccordionItemProps> = ({
  title,
  headerRight,
  defaultOpen = false,
  isActiveCard = false,
  isDarkMode = false,
  containerStyle,
  children,
}) => {
  const { colors } = useApp();
  const [open, setOpen] = useState(defaultOpen);
  const [measuredHeight, setMeasuredHeight] = useState<number>(100);

  const heightProgress = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current;
  const chevronProgress = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(heightProgress, {
        toValue: open ? 1 : 0,
        duration: 450,
        easing: HEIGHT_EASING,
        useNativeDriver: false,
      }),
      Animated.timing(chevronProgress, {
        toValue: open ? 1 : 0,
        duration: 350,
        easing: CHEVRON_EASING,
        useNativeDriver: true,
      }),
    ]).start();
  }, [open, heightProgress, chevronProgress]);

  const maxHeight = heightProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(measuredHeight, 40)],
  });

  const chevronRotate = chevronProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isActiveCard ? colors.brandTint : colors.surface2,
          borderColor: isActiveCard ? colors.brandPrimary : colors.borderSubtle,
        },
        containerStyle,
      ]}
    >
      <TouchableOpacity
        style={styles.headerBtn}
        onPress={() => setOpen((prev) => !prev)}
        activeOpacity={0.75}
      >
        <Text
          style={[
            styles.title,
            { color: isActiveCard ? colors.brandPrimary : colors.inkPrimary },
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>

        <View style={styles.rightCluster}>
          {headerRight}
          <Animated.Text
            style={[
              styles.chevron,
              isDarkMode && styles.chevronDark,
              { transform: [{ rotate: chevronRotate }] },
            ]}
          >
            ⌄
          </Animated.Text>
        </View>
      </TouchableOpacity>

      {/* Hidden measurement layer so maxHeight always equals exact natural content height */}
      <View
        style={styles.measureLayer}
        pointerEvents="none"
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > 0 && h !== measuredHeight) {
            setMeasuredHeight(h);
          }
        }}
      >
        <View style={styles.bodyInner}>{children}</View>
      </View>

      {/* Visible Animated Accordion Body */}
      <Animated.View style={[styles.bodyWrapper, { maxHeight, opacity: heightProgress }]}>
        <View style={styles.bodyInner}>{children}</View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    position: 'relative',
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  cardActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  titleDark: {
    color: '#F8FAFC',
  },
  titleActive: {
    color: '#4338CA',
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  chevron: {
    fontSize: 17,
    fontWeight: '700',
    color: '#64748B',
    lineHeight: 20,
    marginTop: -2,
  },
  chevronDark: {
    color: '#94A3B8',
  },
  measureLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    opacity: 0,
    zIndex: -1,
  },
  bodyWrapper: {
    overflow: 'hidden',
  },
  bodyInner: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
});
