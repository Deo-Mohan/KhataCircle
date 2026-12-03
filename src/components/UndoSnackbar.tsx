/**
 * KhataCircle — Global Undo Snackbar
 * Slides up from below with a spring curve cubic-bezier(0.34, 1.56, 0.64, 1)
 * and runs a 3s draining progress bar (scaleX(1) -> scaleX(0), transform-origin: left).
 * Auto-dismisses when the timer ends, or hides immediately when Undo is clicked.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';

export interface UndoSnackbarPayload {
  message: string;
  undoLabel?: string;
  durationMs?: number;
  onUndo: () => Promise<void> | void;
}

interface ActiveSnackbar extends UndoSnackbarPayload {
  id: number;
  durationMs: number;
}

type Listener = (payload: ActiveSnackbar) => void;
const listeners = new Set<Listener>();
let nextSnackbarId = 1;

export function showUndoSnackbar(payload: UndoSnackbarPayload): void {
  const item: ActiveSnackbar = {
    ...payload,
    id: nextSnackbarId++,
    durationMs: payload.durationMs ?? 3000,
  };
  listeners.forEach((fn) => fn(item));
}

const WEB_STYLE_ID = 'kc-undo-snackbar-keyframes';

function ensureWebSnackbarKeyframes(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById(WEB_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = WEB_STYLE_ID;
  styleEl.textContent = `
    @keyframes kcSnackbarSlideUp {
      0% {
        opacity: 0;
        transform: translate3d(0, 28px, 0) scale(0.96);
      }
      100% {
        opacity: 1;
        transform: translate3d(0, 0, 0) scale(1);
      }
    }
    @keyframes kcSnackbarDrain {
      0% {
        transform: scaleX(1);
      }
      100% {
        transform: scaleX(0);
      }
    }
    .kc-undo-snackbar-enter {
      will-change: transform, opacity;
      animation: kcSnackbarSlideUp 380ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
    }
    .kc-undo-snackbar-drain {
      will-change: transform;
      transform-origin: left center;
      animation: kcSnackbarDrain 3000ms linear forwards;
    }
    @media (prefers-reduced-motion: reduce) {
      .kc-undo-snackbar-enter {
        animation: none;
      }
    }
  `;
  document.head.appendChild(styleEl);
}

export const UndoSnackbarHost: React.FC = () => {
  const { colors, isDarkMode } = useApp();
  const insets = useSafeAreaInsets();
  const [active, setActive] = useState<ActiveSnackbar | null>(null);

  const slideAnim = useRef(new Animated.Value(28)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onShow: Listener = (item) => {
      setActive(item);
    };
    listeners.add(onShow);
    return () => {
      listeners.delete(onShow);
    };
  }, []);

  useEffect(() => {
    if (!active) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setActive(null);
    }, active.durationMs);

    if (Platform.OS === 'web') {
      ensureWebSnackbarKeyframes();
    } else {
      slideAnim.setValue(28);
      opacityAnim.setValue(0);
      progressAnim.setValue(1);

      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          friction: 6,
          tension: 110,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(progressAnim, {
          toValue: 0,
          duration: active.durationMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]).start();
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [active, opacityAnim, progressAnim, slideAnim]);

  if (!active) return null;

  const handleUndo = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const undoFn = active.onUndo;
    setActive(null);
    void Promise.resolve(undoFn()).catch((err) => {
      console.warn('Undo action failed:', err);
    });
  };

  const bgColor = isDarkMode ? colors.surface2 : '#0F172A';
  const borderColor = isDarkMode ? colors.borderSubtle : '#1E293B';
  const textColor = '#F8FAFC';
  const accentColor = isDarkMode ? '#818CF8' : '#A5B4FC';

  const webCardProps =
    Platform.OS === 'web'
      ? ({ className: 'kc-undo-snackbar-enter' } as Record<string, unknown>)
      : {};

  return (
    <View
      pointerEvents="box-none"
      style={[styles.portal, { bottom: Math.max(insets.bottom, 16) + 12 }]}
    >
      <Animated.View
        key={active.id}
        style={[
          styles.card,
          { backgroundColor: bgColor, borderColor },
          Platform.OS !== 'web' && {
            opacity: opacityAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
        accessibilityLiveRegion="polite"
        {...webCardProps}
      >
        <View style={styles.contentRow}>
          <Text style={[styles.message, { color: textColor }]} numberOfLines={2}>
            {active.message}
          </Text>
          <TouchableOpacity
            style={[styles.undoBtn, { backgroundColor: 'rgba(129, 140, 248, 0.16)' }]}
            onPress={handleUndo}
            activeOpacity={0.75}
            accessibilityRole="button"
          >
            <Text style={[styles.undoText, { color: accentColor }]}>
              {active.undoLabel ?? 'Undo'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.progressTrack}>
          {Platform.OS === 'web' ? (
            React.createElement('div', {
              key: `bar_${active.id}`,
              className: 'kc-undo-snackbar-drain',
              style: {
                height: '100%',
                width: '100%',
                backgroundColor: accentColor,
                animationDuration: `${active.durationMs}ms`,
              },
            })
          ) : (
            <Animated.View
              style={[
                styles.progressFill,
                {
                  backgroundColor: accentColor,
                  transform: [{ scaleX: progressAnim }],
                },
              ]}
            />
          )}
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  portal: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 8,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  message: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  undoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  undoText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  progressTrack: {
    height: 3,
    width: '100%',
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    width: '100%',
  },
});
