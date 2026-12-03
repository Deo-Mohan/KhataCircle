/**
 * KhataCircle ChaiUI — Tactile Button Primitive
 * Supports primary, secondary, danger, and ghost variants with spring press feedback,
 * loading spinner state, and Light / Walnut & Linen / Dark contrast awareness.
 */

import React, { useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  Animated,
  StyleProp,
  ViewStyle,
  TextStyle,
  View,
} from 'react-native';
import { useApp } from '../../context/AppContext';
import { theme } from '../../utils/theme';

export type ChaiButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ChaiButtonSize = 'sm' | 'md' | 'lg';

export interface ChaiButtonProps {
  title: string;
  onPress: () => void;
  variant?: ChaiButtonVariant;
  size?: ChaiButtonSize;
  disabled?: boolean;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

export const ChaiButton: React.FC<ChaiButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  isLoading = false,
  leftIcon,
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const { colors, themeMode } = useApp();
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || isLoading;

  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const bgByVariant: Record<ChaiButtonVariant, string> = {
    primary: colors.brandPrimary,
    secondary: colors.brandTint,
    danger: '#EF4444',
    ghost: 'transparent',
  };

  const borderByVariant: Record<ChaiButtonVariant, string> = {
    primary: colors.brandPrimary,
    secondary: colors.borderSubtle,
    danger: '#DC2626',
    ghost: 'transparent',
  };

  const textByVariant: Record<ChaiButtonVariant, string> = {
    primary: themeMode === 'walnut' ? colors.canvas : '#FFFFFF',
    secondary: colors.brandPrimary,
    danger: '#FFFFFF',
    ghost: colors.brandPrimary,
  };

  const heightStyle: ViewStyle =
    size === 'sm'
      ? { minHeight: 38, paddingHorizontal: 12, borderRadius: 10 }
      : size === 'lg'
      ? { minHeight: 52, paddingHorizontal: 20, borderRadius: 14 }
      : { minHeight: 46, paddingHorizontal: 16, borderRadius: 12 };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={() => !isDisabled && animateScale(0.97)}
        onPressOut={() => animateScale(1)}
        disabled={isDisabled}
        activeOpacity={0.85}
        accessibilityLabel={accessibilityLabel || title}
        style={[
          styles.button,
          heightStyle,
          {
            backgroundColor: bgByVariant[variant],
            borderColor: borderByVariant[variant],
            borderWidth: variant === 'ghost' ? 0 : 1.5,
            opacity: isDisabled ? 0.55 : 1,
          },
        ]}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={textByVariant[variant]} />
        ) : (
          <View style={styles.contentRow}>
            {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
            <Text
              style={[
                styles.label,
                size === 'sm' && styles.labelSm,
                size === 'lg' && styles.labelLg,
                { color: textByVariant[variant] },
                textStyle,
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSlot: {
    marginRight: 7,
  },
  label: {
    fontSize: 14,
    fontFamily: theme.typography.fonts.bodyBold,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  labelSm: {
    fontSize: 12.5,
  },
  labelLg: {
    fontSize: 15,
  },
});
