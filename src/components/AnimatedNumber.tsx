/**
 * KhataCircle — Smooth Increasing Number Animation
 * Counts smoothly from 0 (or previous value) to the target value using an
 * exponential ease-out curve synced to vsync frames, with tabular numeric alignment.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Text, StyleProp, TextStyle } from 'react-native';
import { interpolateAnimatedValue } from '../utils/numberAnimation';

export interface AnimatedNumberProps {
  /** Target numeric value to display. */
  value: number;
  /** Optional value formatter (e.g. formatCurrency for ₹ grouping). */
  formatter?: (val: number) => string;
  /** Animation duration in milliseconds (default: 600ms). */
  duration?: number;
  /** When true, initial mount animates smoothly from 0 -> value. */
  animateOnMount?: boolean;
  /** Changing this key restarts the count-up animation cleanly from 0 -> value. */
  triggerKey?: string | number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}

const FRAME_INTERVAL_MS = 28; // ~35fps cap keeps Hermes/React renders ultra-light

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  formatter,
  duration = 480,
  animateOnMount = true,
  triggerKey,
  style,
  numberOfLines,
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const startInitial = animateOnMount ? 0 : safeTarget;

  const [displayValue, setDisplayValue] = useState<number>(startInitial);
  const currentValueRef = useRef<number>(startInitial);
  const prevTriggerKeyRef = useRef<string | number | undefined>(triggerKey);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    const triggerChanged = prevTriggerKeyRef.current !== triggerKey;
    prevTriggerKeyRef.current = triggerKey;

    if (rafIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const fromValue = triggerChanged ? 0 : currentValueRef.current;

    if (
      duration <= 0 ||
      typeof requestAnimationFrame !== 'function' ||
      Math.abs(safeTarget - fromValue) < 0.0001
    ) {
      currentValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    if (triggerChanged) {
      currentValueRef.current = 0;
      setDisplayValue(0);
    }

    let startTimestamp: number | null = null;
    let lastRenderTimestamp = 0;

    const step = (timestamp: number) => {
      if (startTimestamp === null) {
        startTimestamp = timestamp;
        lastRenderTimestamp = timestamp;
      }
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(1, elapsed / duration);

      if (progress < 1) {
        if (timestamp - lastRenderTimestamp >= FRAME_INTERVAL_MS) {
          lastRenderTimestamp = timestamp;
          const nextValue = interpolateAnimatedValue(fromValue, safeTarget, progress);
          currentValueRef.current = nextValue;
          setDisplayValue(nextValue);
        }
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        currentValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(step);

    return () => {
      if (rafIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [safeTarget, duration, triggerKey]);

  const renderedText = formatter
    ? formatter(displayValue)
    : Math.round(displayValue).toString();

  return (
    <Text
      style={[style, { fontVariant: ['tabular-nums'] }]}
      numberOfLines={numberOfLines}
    >
      {renderedText}
    </Text>
  );
};
