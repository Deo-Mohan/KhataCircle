/**
 * KhataCircle — Verified Creator Attribution Badge
 * Subtle, tamper-aware footer attribution for Krishna Mohan.
 */

import React from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { verifyCreatorIntegrity } from '../core/CreatorWatermark';
import { useApp } from '../context/AppContext';

export interface CreatorBadgeProps {
  compact?: boolean;
}

export const CreatorBadge: React.FC<CreatorBadgeProps> = ({ compact = false }) => {
  const { colors } = useApp();
  const integrity = verifyCreatorIntegrity();

  const handleOpenCreator = () => {
    void Linking.openURL(integrity.creatorUrl);
  };

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <Text style={[styles.text, { color: colors.inkTertiary }]}>
        Made with ❤️ by{' '}
        <Text
          style={[styles.link, { color: colors.brandPrimary }]}
          onPress={handleOpenCreator}
        >
          {integrity.creatorName}
        </Text>
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 18,
    marginBottom: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  compactContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  text: {
    fontSize: 13,
    fontWeight: '600',
  },
  link: {
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  sigText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
    opacity: 0.85,
  },
});
