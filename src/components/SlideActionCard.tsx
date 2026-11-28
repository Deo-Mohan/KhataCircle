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

interface SlideActionCardProps {
  isPinned?: boolean;
  onPin: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}

const ACTION_PANEL_WIDTH = 140;

export const SlideActionCard: React.FC<SlideActionCardProps> = ({
  isPinned = false,
  onPin,
  onDelete,
  children,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const [isOpen, setIsOpen] = useState(false);

  const snapOpen = () => {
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
      {/* Underlying Actions Panel (Revealed on slide from left-to-right) */}
      <View style={styles.actionsPanel}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.pinBtn, isPinned && styles.unpinBtn]}
          onPress={() => {
            snapClosed();
            onPin();
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionIcon}>{isPinned ? '📍' : '📌'}</Text>
          <Text style={styles.actionText}>{isPinned ? 'Unpin' : 'Pin'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.deleteBtn]}
          onPress={() => {
            snapClosed();
            onDelete();
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionIcon}>🗑️</Text>
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </View>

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
    borderRadius: 14,
    overflow: 'hidden',
  },
  actionsPanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    width: ACTION_PANEL_WIDTH,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    overflow: 'hidden',
    zIndex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginHorizontal: 3,
    marginVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  pinBtn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  unpinBtn: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  actionIcon: {
    fontSize: 13,
    marginBottom: 2,
  },
  actionText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardWrapper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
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
