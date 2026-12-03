/**
 * KhataCircle — Reusable Profile & Customer Avatar Component
 * Displays a custom cropped photo when `imageUrl` is set, or falls back to
 * a deterministic multi-color circular initial badge.
 */

import React from 'react';
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { getAvatarInitial, getAvatarPalette } from '../utils/avatarColors';

export interface AvatarBadgeProps {
  name: string;
  imageUrl?: string | null;
  size?: number;
  borderRadius?: number;
  isDarkMode?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  name,
  imageUrl,
  size = 44,
  borderRadius,
  isDarkMode = false,
  style,
}) => {
  const radius = borderRadius !== undefined ? borderRadius : size / 2;
  const palette = getAvatarPalette(name, isDarkMode);
  const cleanUri = imageUrl?.trim();

  if (cleanUri) {
    return (
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: palette.border,
          },
          style,
        ]}
      >
        <Image
          source={{ uri: cleanUri }}
          style={{
            width: size - 3,
            height: size - 3,
            borderRadius: Math.max(0, radius - 1.5),
          }}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.initial,
          {
            color: palette.text,
            fontSize: Math.round(size * 0.41),
          },
        ]}
      >
        {getAvatarInitial(name)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: {
    fontWeight: '800',
  },
});
