/**
 * KhataCircle — SlideActionCard
 * Enables sliding card from left-to-right to reveal Pin (max 3) and Delete actions.
 * Works seamlessly with PanResponder across Mobile & Web.
 */

import React, { useRef, useState } from 'react';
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
import { PinActionIcon, TrashActionIcon } from './svg/LedgerIcons';
import { useApp } from '../context/AppContext';
import { triggerLightHaptic } from '../utils/haptics';

interface SlideActionCardProps {
  isPinned?: boolean;
  onPin: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}

const ACTION_PANEL_WIDTH = 112;

export const SlideActionCard: React.FC<SlideActionCardProps> = ({
  isPinned = false,
  onPin,
  onDelete,
  children,
}) => {
  const { colors, hapticsEnabled } = useApp();
  const hapticsRef = useRef(hapticsEnabled);
  hapticsRef.current = hapticsEnabled;
  const translateX = useRef(new Animated.Value(0)).current;
  const [isOpen, setIsOpen] = useState(false);

  const actionsOpacity = translateX.interpolate({
    inputRange: [0, 12],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const snapOpen = () => {
    triggerLightHaptic(hapticsRef.current);
    Animated.spring(translateX, {
      toValue: ACTION_PANEL_WIDTH,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
    setIsOpen(true);
  };

  const snapClosed = () => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
    setIsOpen(false);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        // Only capture horizontal movements (sliding from left to right)
        return Math.abs(gestureState.dx) > 12 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderMove: (_: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        const base = isOpen ? ACTION_PANEL_WIDTH : 0;
        const target = Math.max(0, Math.min(ACTION_PANEL_WIDTH + 20, base + gestureState.dx));
        translateX.setValue(target);
      },
      onPanResponderRelease: (_: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        if (gestureState.dx > 40 || (isOpen && gestureState.dx > -30)) {
          snapOpen();
        } else {
          snapClosed();
        }
      },
      onPanResponderTerminate: () => {
        snapClosed();
      },
    })
  ).current;

  return (
    <View style={styles.container}>
      {/* Underlying Actions Panel (Icon-only, hidden until swiped) */}
      <Animated.View style={[styles.actionsPanel, { opacity: actionsOpacity }]} pointerEvents={isOpen ? 'auto' : 'none'}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            snapClosed();
            onPin();
          }}
          activeOpacity={0.7}
          accessibilityLabel={isPinned ? 'Unpin' : 'Pin'}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <PinActionIcon
            size={23}
            color={isPinned ? '#D97706' : colors.inkPrimary}
            filled={isPinned}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            snapClosed();
            onDelete();
          }}
          activeOpacity={0.7}
          accessibilityLabel="Delete"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <TrashActionIcon size={23} color="#EF4444" />
        </TouchableOpacity>
      </Animated.View>

      {/* Foreground Sliding Card */}
      <Animated.View
        style={[
          styles.cardWrapper,
          {
            transform: [{ translateX }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Pinned Badge if item is pinned (positioned top-left with no background) */}
        {isPinned && (
          <View style={styles.pinnedBadge} pointerEvents="none">
            <Text style={styles.pinnedBadgeText}>📌</Text>
          </View>
        )}

        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    marginBottom: 10,
    borderRadius: 16,
    overflow: 'hidden',
  },
  actionsPanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    width: ACTION_PANEL_WIDTH,
    backgroundColor: 'transparent',
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 6,
  },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: 'transparent',
  },
  cardWrapper: {
    backgroundColor: 'transparent',
    borderRadius: 16,
    zIndex: 2,
    position: 'relative',
  },
  pinnedBadge: {
    position: 'absolute',
    top: 6,
    left: 8,
    backgroundColor: 'transparent',
    padding: 0,
    borderWidth: 0,
    zIndex: 5,
  },
  pinnedBadgeText: {
    fontSize: 12,
  },
});
