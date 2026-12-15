import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { useApp } from '../context/AppContext';
import { triggerLightHaptic } from '../utils/haptics';

export interface PrivacyAmountProps {
  /** Whether app-wide Privacy Mode is currently active. */
  privacyMode: boolean;
  /** The real unmasked amount node (Text or AnimatedNumber). */
  children: React.ReactNode;
  /** Masked placeholder shown while Privacy Mode is active (default: '₹••••'). */
  maskText?: string;
  /** TextStyle applied to the masked placeholder so it matches the unmasked amount. */
  style?: StyleProp<TextStyle>;
  /** Hold duration in ms required to peek the real amount (default: 1000ms). */
  holdDurationMs?: number;
  /** How long the peeked amount stays visible before re-masking (default: 5000ms). */
  peekDurationMs?: number;
  /** Show a subtle 'Hold 2s to peek' hint below the amount (ideal for hero cards). */
  showHint?: boolean;
  /** Optional custom color for the hint text. */
  hintColor?: string;
  numberOfLines?: number;
}

/**
 * Wraps a monetary amount and masks it when Privacy Mode is enabled.
 * Holding the masked text for 2 seconds temporarily reveals the real balance
 * with a live countdown (5s, 4s, 3s, 2s, 1s).
 */
export const PrivacyAmount: React.FC<PrivacyAmountProps> = ({
  privacyMode,
  children,
  maskText,
  style,
  holdDurationMs = 1000,
  peekDurationMs = 5000,
  showHint = false,
  hintColor = '#64748B',
  numberOfLines,
}) => {
  const { hapticsEnabled, currency } = useApp();
  const resolvedMaskText = maskText ?? `${currency.symbol.trim()}••••`;
  const [isHolding, setIsHolding] = useState(false);
  const [isPeeking, setIsPeeking] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(peekDurationMs / 1000));
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const justRevealedRef = useRef(false);

  const clearTimers = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  };

  useEffect(() => {
    if (!privacyMode) {
      clearTimers();
      setIsHolding(false);
      setIsPeeking(false);
      justRevealedRef.current = false;
    }
    return clearTimers;
  }, [privacyMode]);

  if (!privacyMode) {
    return <>{children}</>;
  }

  const startPeekCountdown = () => {
    const totalSeconds = Math.max(1, Math.ceil(peekDurationMs / 1000));
    setSecondsLeft(totalSeconds);
    setIsPeeking(true);

    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }

    let remaining = totalSeconds;
    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setIsPeeking(false);
        justRevealedRef.current = false;
      } else {
        setSecondsLeft(remaining);
      }
    }, 1000);
  };

  const handlePressIn = () => {
    if (isPeeking) return;
    setIsHolding(true);
    justRevealedRef.current = false;

    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      justRevealedRef.current = true;
      setIsHolding(false);
      triggerLightHaptic(hapticsEnabled);
      startPeekCountdown();
    }, holdDurationMs);
  };

  const handlePressOut = () => {
    setIsHolding(false);
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={(e) => {
        if (justRevealedRef.current || isPeeking) {
          e.stopPropagation?.();
          justRevealedRef.current = false;
        }
      }}
      accessibilityRole="button"
      accessibilityHint="Press and hold for 1 second to reveal amount"
    >
      {isPeeking ? (
        children
      ) : (
        <Text style={[style, isHolding && { opacity: 0.5 }]} numberOfLines={numberOfLines}>
          {resolvedMaskText}
        </Text>
      )}
      {showHint ? (
        <Text style={[styles.hintText, { color: hintColor }]}>
          {isPeeking
            ? `Visible for ${secondsLeft}s`
            : isHolding
            ? 'Keep holding…'
            : '👁 Hold 1s to peek'}
        </Text>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hintText: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: 0.2,
  },
});
