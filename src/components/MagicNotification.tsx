/**
 * KhataCircle — Magic UI Inspired Animated Notification & Toast Component
 * Features:
 * - Fluid spring entrance with scale and slide-down physics
 * - Squircle emoji badge with semantic background colors
 * - Multi-layer soft elevation shadow matching modern design systems
 * - Automatic auto-dismiss with swipe/tap to dismiss
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { dataEventHub } from '../core/DataEventHub';

export interface MagicNotificationItem {
  id?: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  time: string;
}

interface MagicNotificationCardProps {
  item: MagicNotificationItem;
  onPress?: () => void;
  style?: any;
}

export const MagicNotificationCard: React.FC<MagicNotificationCardProps> = ({
  item,
  onPress,
  style,
}) => {
  const { colors } = useApp();
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
        style,
      ]}
    >
      <View style={styles.contentRow}>
        <View style={[styles.iconBox, { backgroundColor: item.color }]}>
          <Text style={styles.iconText}>{item.icon}</Text>
        </View>

        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text style={[styles.titleText, { color: colors.inkPrimary }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.dotSeparator, { color: colors.inkTertiary }]}>·</Text>
            <Text style={[styles.timeText, { color: colors.inkTertiary }]}>{item.time}</Text>
          </View>
          <Text style={[styles.descText, { color: colors.inkSecondary }]} numberOfLines={2}>
            {item.description}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

interface MagicNotificationToastProps {
  item: MagicNotificationItem | null;
  visible: boolean;
  onDismiss: () => void;
  durationMs?: number;
}

export const MagicNotificationToast: React.FC<MagicNotificationToastProps> = ({
  item,
  visible,
  onDismiss,
  durationMs = 3800,
}) => {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    let timer: NodeJS.Timeout;

    if (visible && item) {
      // Animate In: Spring slide down and scale up
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 80,
          friction: 9,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          tension: 70,
          friction: 8,
        }),
      ]).start();

      timer = setTimeout(() => {
        handleDismiss();
      }, durationMs);
    } else {
      handleDismiss();
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [visible, item]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -120,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.92,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  if (!item && !visible) return null;

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.toastWrapper,
        {
          top: Math.max(insets.top, 10) + 6,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {item ? (
        <MagicNotificationCard item={item} onPress={handleDismiss} />
      ) : null}
    </Animated.View>
  );
};

export const MagicNotificationHost: React.FC = () => {
  const [item, setItem] = useState<MagicNotificationItem | null>(null);

  useEffect(() => {
    const unsub = dataEventHub.on('transaction:added_toast', (payload) => {
      setItem({
        name: payload.name,
        description: payload.description,
        icon: payload.icon,
        color: payload.color,
        time: payload.time || 'Just now',
      });
    });
    return unsub;
  }, []);

  return (
    <MagicNotificationToast
      item={item}
      visible={Boolean(item)}
      onDismiss={() => setItem(null)}
    />
  );
};

const styles = StyleSheet.create({
  toastWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 99999,
    elevation: 24,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.06)',
    // Multi-layer modern elevation
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 8,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  iconText: {
    fontSize: 22,
  },
  textCol: {
    flex: 1,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  titleText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  dotSeparator: {
    marginHorizontal: 5,
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '700',
  },
  timeText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  descText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
    lineHeight: 18,
  },
});
