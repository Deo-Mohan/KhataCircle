/**
 * KhataCircle — BidirectionalSwipeRow
 * Supports swiping right (to reveal left actions like Edit / Mark Calculated)
 * and swiping left (to reveal right actions like Delete to Bin).
 * Works seamlessly with PanResponder across Mobile & Web.
 */

import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  PanResponder,
  TouchableOpacity,
  GestureResponderEvent,
  PanResponderGestureState,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { triggerLightHaptic } from '../utils/haptics';

export interface SwipeActionItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  onPress: () => void;
}

interface BidirectionalSwipeRowProps {
  /** Actions revealed when swiping right (left side of row). */
  leftActions?: SwipeActionItem[];
  /** Actions revealed when swiping left (right side of row). */
  rightActions?: SwipeActionItem[];
  children: React.ReactNode;
}

const ACTION_BTN_WIDTH = 64;

export const BidirectionalSwipeRow: React.FC<BidirectionalSwipeRowProps> = ({
  leftActions = [],
  rightActions = [],
  children,
}) => {
  const { hapticsEnabled } = useApp();
  const hapticsRef = useRef(hapticsEnabled);
  hapticsRef.current = hapticsEnabled;
  const translateX = useRef(new Animated.Value(0)).current;
  const openSideRef = useRef<'none' | 'left' | 'right'>('none');

  const leftPanelWidth = leftActions.length * ACTION_BTN_WIDTH;
  const rightPanelWidth = rightActions.length * ACTION_BTN_WIDTH;

  const snapTo = (side: 'none' | 'left' | 'right') => {
    if (side !== 'none' && openSideRef.current !== side) {
      triggerLightHaptic(hapticsRef.current);
    }
    const toValue =
      side === 'left' ? leftPanelWidth : side === 'right' ? -rightPanelWidth : 0;
    openSideRef.current = side;
    Animated.spring(translateX, {
      toValue,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (
        _: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        return (
          Math.abs(gestureState.dx) > 12 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.2
        );
      },
      onPanResponderMove: (
        _: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        const base =
          openSideRef.current === 'left'
            ? leftPanelWidth
            : openSideRef.current === 'right'
            ? -rightPanelWidth
            : 0;
        const minX = rightPanelWidth > 0 ? -(rightPanelWidth + 18) : 0;
        const maxX = leftPanelWidth > 0 ? leftPanelWidth + 18 : 0;
        const next = Math.max(minX, Math.min(maxX, base + gestureState.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (
        _: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        const { dx } = gestureState;
        const current = openSideRef.current;

        if (current === 'none') {
          if (dx > 40 && leftPanelWidth > 0) {
            snapTo('left');
          } else if (dx < -40 && rightPanelWidth > 0) {
            snapTo('right');
          } else {
            snapTo('none');
          }
        } else if (current === 'left') {
          if (dx < -30) {
            snapTo('none');
          } else {
            snapTo('left');
          }
        } else {
          if (dx > 30) {
            snapTo('none');
          } else {
            snapTo('right');
          }
        }
      },
      onPanResponderTerminate: () => {
        snapTo(openSideRef.current);
      },
    })
  ).current;

  return (
    <View style={styles.container}>
      {/* Left Actions Panel (revealed when swiping right) */}
      {leftActions.length > 0 && (
        <View style={[styles.sidePanel, styles.leftPanel, { width: leftPanelWidth }]}>
          {leftActions.map((act) => (
            <TouchableOpacity
              key={act.key}
              style={[styles.actionBtn, { backgroundColor: act.bgColor }]}
              onPress={() => {
                snapTo('none');
                act.onPress();
              }}
              activeOpacity={0.75}
              accessibilityLabel={act.label}
            >
              {act.icon}
              <Text style={[styles.actionLabel, { color: act.color }]} numberOfLines={1}>
                {act.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Right Actions Panel (revealed when swiping left) */}
      {rightActions.length > 0 && (
        <View style={[styles.sidePanel, styles.rightPanel, { width: rightPanelWidth }]}>
          {rightActions.map((act) => (
            <TouchableOpacity
              key={act.key}
              style={[styles.actionBtn, { backgroundColor: act.bgColor }]}
              onPress={() => {
                snapTo('none');
                act.onPress();
              }}
              activeOpacity={0.75}
              accessibilityLabel={act.label}
            >
              {act.icon}
              <Text style={[styles.actionLabel, { color: act.color }]} numberOfLines={1}>
                {act.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Foreground Row Content */}
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sidePanel: {
    position: 'absolute',
    top: 4,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  leftPanel: {
    left: 0,
  },
  rightPanel: {
    right: 0,
  },
  actionBtn: {
    width: 56,
    height: '90%',
    minHeight: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  actionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 3,
  },
});
