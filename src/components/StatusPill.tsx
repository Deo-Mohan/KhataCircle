/**
 * KhataCircle — Interactive 3-State Status Pill
 * Transitions smoothly between 'idle', 'loading', and 'success' states
 * for async actions like ledger sync, backup, and optimization.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';

export type StatusPillState = 'idle' | 'loading' | 'success';

interface StatusPillProps {
  labels?: {
    idle: string;
    loading: string;
    success: string;
  };
  onPress: () => Promise<boolean | void> | boolean | void;
  resetAfterMs?: number;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_LABELS = {
  idle: 'Sync Now',
  loading: 'Syncing…',
  success: 'Synced',
};

export const StatusPill: React.FC<StatusPillProps> = ({
  labels = DEFAULT_LABELS,
  onPress,
  resetAfterMs = 2400,
  style,
}) => {
  const { colors } = useApp();
  const [state, setState] = useState<StatusPillState>('idle');
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const pulseFeedback = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.97,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleRun = async () => {
    if (state === 'loading') return;
    if (state === 'success') {
      if (timerRef.current) clearTimeout(timerRef.current);
      setState('idle');
      return;
    }

    pulseFeedback();
    setState('loading');
    try {
      const result = await onPress();
      if (result === false) {
        setState('idle');
        return;
      }
      setState('success');
      pulseFeedback();
      if (resetAfterMs > 0) {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setState('idle');
        }, resetAfterMs);
      }
    } catch {
      setState('idle');
    }
  };

  const isSuccess = state === 'success';
  const isLoading = state === 'loading';

  const containerBg = isSuccess
    ? colors.assetBg
    : isLoading
      ? colors.brandTint
      : colors.surface2;
  const borderColor = isSuccess
    ? colors.assetPrimary
    : isLoading
      ? colors.brandPrimary
      : colors.borderSubtle;
  const textColor = isSuccess ? colors.assetPrimary : colors.brandPrimary;

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        style={[
          styles.pill,
          { backgroundColor: containerBg, borderColor },
          style,
        ]}
        onPress={handleRun}
        disabled={isLoading}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityState={{ busy: isLoading }}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : isSuccess ? (
          <View style={[styles.checkWrap, { backgroundColor: colors.assetPrimary }]}>
            <Svg width={12} height={12} viewBox="0 0 16 16" fill="none">
              <Path
                d="M3.5 8.5L6.5 11.5L12.5 4.5"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        ) : null}
        <Text style={[styles.label, { color: textColor }]}>{labels[state]}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: theme.radius.full,
    borderWidth: 1,
  },
  checkWrap: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
});
