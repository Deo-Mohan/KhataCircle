/**
 * KhataCircle ChaiUI — Typography Primitive
 * Maps semantic text variants to Fraunces (headings) and Inter (body/labels)
 * while resolving colors from the active Light / Walnut / Dark theme.
 */

import React from 'react';
import { Text, TextProps, StyleSheet, TextStyle } from 'react-native';
import { useApp } from '../../context/AppContext';
import { theme } from '../../utils/theme';

export type ChaiTextVariant = 'heading' | 'subheading' | 'body' | 'label' | 'caption';

export interface ChaiTextProps extends TextProps {
  variant?: ChaiTextVariant;
  tone?: 'primary' | 'secondary' | 'tertiary' | 'brand' | 'danger' | 'success';
}

export const ChaiText: React.FC<ChaiTextProps> = ({
  variant = 'body',
  tone = 'primary',
  style,
  children,
  ...rest
}) => {
  const { colors } = useApp();

  const toneColor: Record<NonNullable<ChaiTextProps['tone']>, string> = {
    primary: colors.inkPrimary,
    secondary: colors.inkSecondary,
    tertiary: colors.inkTertiary,
    brand: colors.brandPrimary,
    danger: colors.liabilityPrimary,
    success: colors.assetDark,
  };

  const variantStyle: TextStyle = styles[variant];

  return (
    <Text
      style={[variantStyle, { color: toneColor[tone] }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
};

const styles = StyleSheet.create({
  heading: {
    fontSize: 22,
    fontFamily: theme.typography.fonts.headingBold,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: 16,
    fontFamily: theme.typography.fonts.headingSemiBold,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  body: {
    fontSize: 14,
    fontFamily: theme.typography.fonts.bodyRegular,
    lineHeight: 20,
  },
  label: {
    fontSize: 12,
    fontFamily: theme.typography.fonts.bodySemiBold,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  caption: {
    fontSize: 11,
    fontFamily: theme.typography.fonts.bodyMedium,
    fontWeight: '500',
  },
});
