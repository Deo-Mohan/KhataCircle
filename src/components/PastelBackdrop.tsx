/**
 * KhataCircle — Pastel Pop Ambient Mesh Background
 * Renders soft, zero-lag multi-color pastel corner washes (Peach, Sky, Mint, Lavender)
 * only when the Pastel Pop theme is active.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useApp } from '../context/AppContext';

export const PastelBackdrop: React.FC = () => {
  const { themeMode } = useApp();
  if (themeMode !== 'pastel') return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Top-left Warm Peach wash */}
      <View
        style={[
          styles.blob,
          {
            top: -70,
            left: -60,
            width: 240,
            height: 240,
            backgroundColor: 'rgba(251, 146, 60, 0.16)',
          },
        ]}
      />
      {/* Top-right Sky Blue wash */}
      <View
        style={[
          styles.blob,
          {
            top: -50,
            right: -70,
            width: 250,
            height: 250,
            backgroundColor: 'rgba(56, 189, 248, 0.16)',
          },
        ]}
      />
      {/* Mid-right Soft Rose/Lavender wash */}
      <View
        style={[
          styles.blob,
          {
            top: '38%',
            right: -80,
            width: 220,
            height: 220,
            backgroundColor: 'rgba(168, 85, 247, 0.12)',
          },
        ]}
      />
      {/* Bottom-left Mint Emerald wash */}
      <View
        style={[
          styles.blob,
          {
            bottom: -60,
            left: -50,
            width: 240,
            height: 240,
            backgroundColor: 'rgba(20, 184, 166, 0.14)',
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  blob: {
    position: 'absolute',
    borderRadius: 999,
  },
});
