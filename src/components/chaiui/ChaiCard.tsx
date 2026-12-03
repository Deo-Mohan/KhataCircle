/**
 * KhataCircle ChaiUI — Surface Card Primitive
 * Theme-aware container supporting standard, muted, and tactile bordered styles.
 */

import React from 'react';
import { View, ViewProps, StyleSheet } from 'react-native';
import { useApp } from '../../context/AppContext';

export interface ChaiCardProps extends ViewProps {
  variant?: 'elevated' | 'muted' | 'tactile';
  padding?: number;
}

export const ChaiCard: React.FC<ChaiCardProps> = ({
  variant = 'elevated',
  padding = 16,
  style,
  children,
  ...rest
}) => {
  const { colors, isDarkMode } = useApp();

  const backgroundColor = variant === 'muted' ? colors.surface2 : colors.surface1;
  const borderColor = variant === 'tactile' ? colors.borderBold : colors.borderSubtle;
  const borderWidth = variant === 'tactile' ? 1.5 : 1;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor,
          borderColor,
          borderWidth,
          padding,
          shadowColor: isDarkMode ? '#000000' : colors.borderBold,
        },
        variant === 'tactile' && styles.tactileShadow,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  tactileShadow: {
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 0,
    elevation: 3,
  },
});
