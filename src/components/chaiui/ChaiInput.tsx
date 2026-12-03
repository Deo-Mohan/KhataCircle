/**
 * KhataCircle ChaiUI — Form Input Primitive
 * Provides unified focus-within border highlight, inline error hints,
 * optional label, and active theme colors across Light / Walnut / Dark modes.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useApp } from '../../context/AppContext';
import { theme } from '../../utils/theme';

export interface ChaiInputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  hint?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export const ChaiInput: React.FC<ChaiInputProps> = ({
  label,
  error,
  hint,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}) => {
  const { colors } = useApp();
  const [isFocused, setIsFocused] = useState(false);

  const borderColor = error
    ? '#EF4444'
    : isFocused
    ? colors.brandPrimary
    : colors.borderSubtle;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <Text style={[styles.label, { color: colors.inkSecondary }]}>{label}</Text>
      ) : null}

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: colors.surface1,
            borderColor,
            color: colors.inkPrimary,
          },
          style,
        ]}
        placeholderTextColor={colors.inkTertiary}
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hintText, { color: colors.inkTertiary }]}>{hint}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12.5,
    fontFamily: theme.typography.fonts.bodySemiBold,
    fontWeight: '700',
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: theme.typography.fonts.bodyRegular,
  },
  errorText: {
    fontSize: 12,
    fontFamily: theme.typography.fonts.bodySemiBold,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 5,
  },
  hintText: {
    fontSize: 11.5,
    fontFamily: theme.typography.fonts.bodyRegular,
    marginTop: 4,
  },
});
