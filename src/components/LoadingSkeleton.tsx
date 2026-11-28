/**
 * KhataCircle — Loading Skeleton Placeholders
 * Screen 31 specification: Geometric shimmer-like gray bars preventing layout shift.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { theme } from '../utils/theme';

export const LoadingSkeleton: React.FC<{ count?: number }> = ({ count = 3 }) => {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.avatarSkeleton} />
          <View style={styles.textColumn}>
            <View style={styles.titleSkeleton} />
            <View style={styles.subtitleSkeleton} />
          </View>
          <View style={styles.amountSkeleton} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  avatarSkeleton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.light.surface2,
    marginRight: 12,
  },
  textColumn: {
    flex: 1,
    gap: 8,
  },
  titleSkeleton: {
    width: '60%',
    height: 16,
    borderRadius: 4,
    backgroundColor: theme.colors.light.surface2,
  },
  subtitleSkeleton: {
    width: '40%',
    height: 12,
    borderRadius: 4,
    backgroundColor: theme.colors.light.surface2,
  },
  amountSkeleton: {
    width: 60,
    height: 20,
    borderRadius: 4,
    backgroundColor: theme.colors.light.surface2,
  },
});

