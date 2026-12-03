/**
 * KhataCircle — Empty Graph Illustration
 * Renders `wired-lineal-153-bar-chart-vertical-grow.svg` via BarChartGrowIcon
 * with automatic Dark Mode stroke & baseline contrast adaptation.
 */

import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useApp } from '../context/AppContext';
import { BarChartGrowIcon } from './svg/LedgerIcons';

interface EmptyGraphIllustrationProps {
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export const EmptyGraphIllustration: React.FC<EmptyGraphIllustrationProps> = ({
  size = 88,
  style,
}) => {
  const { isDarkMode } = useApp();

  return (
    <View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityLabel="Empty graph illustration"
    >
      <BarChartGrowIcon size={size} isDark={isDarkMode} />
    </View>
  );
};
