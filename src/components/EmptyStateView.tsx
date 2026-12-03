/**
 * KhataCircle — Reusable Empty State Component
 * Screen 30 specification: Friendly icon, clear title, descriptive message, and optional CTA button.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ImageSourcePropType } from 'react-native';
import { theme } from '../utils/theme';
import { useApp } from '../context/AppContext';
import { Coin3D } from './Coin3D';
import { BankCapitalAnimation } from './BankCapitalAnimation';
import { PiggyBankIllustration } from './svg/LedgerIcons';

interface EmptyStateViewProps {
  icon?: string;
  imageSource?: ImageSourcePropType;
  showCoin?: boolean;
  showBankAnimation?: boolean;
  showPiggyBank?: boolean;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyStateView: React.FC<EmptyStateViewProps> = ({
  icon = '📋',
  imageSource,
  showCoin = false,
  showBankAnimation = false,
  showPiggyBank = false,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  const { colors, isDarkMode } = useApp();
  const shouldRenderCoin = showCoin || icon === '🪙' || icon === '💰';

  return (
    <View style={styles.container}>
      {imageSource ? (
        <Image source={imageSource} style={styles.illustrationImage} resizeMode="contain" />
      ) : showBankAnimation ? (
        <BankCapitalAnimation size={120} style={styles.coinIcon} />
      ) : showPiggyBank ? (
        <PiggyBankIllustration size={108} isDark={isDarkMode} style={styles.coinIcon} />
      ) : shouldRenderCoin ? (
        <Coin3D size={72} style={styles.coinIcon} />
      ) : (
        <Text style={styles.icon}>{icon}</Text>
      )}
      <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
        {title}
      </Text>
      <Text style={[styles.description, { color: colors.inkSecondary }]}>{description}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.brandPrimary }]}
          onPress={onAction}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 24,
  },
  icon: {
    fontSize: 48,
    marginBottom: 16,
  },
  coinIcon: {
    marginBottom: 14,
  },
  illustrationImage: {
    width: 120,
    height: 120,
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  button: {
    backgroundColor: theme.colors.light.brandPrimary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: theme.radius.md,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});

