/**
 * KhataCircle — Neo-Brutalist Design System Tokens
 * Bold high-contrast outlines, tactile offset drop shadows, punchy colors,
 * clean typography, and zero dead whitespace.
 */

export const theme = {
  colors: {
    light: {
      canvas: '#FDFBF7',
      surface1: '#FFFFFF',
      surface2: '#F4F4F5',
      surfaceMuted: '#E4E4E7',
      borderBold: '#0F172A',
      borderSubtle: '#CBD5E1',
      borderStrong: '#0F172A',
      inkPrimary: '#0F172A',
      inkSecondary: '#334155',
      inkTertiary: '#64748B',
      brandPrimary: '#4F46E5',
      brandHover: '#4338CA',
      brandTint: '#EEF2FF',
      // Asset (You Received / Maine Liye)
      assetPrimary: '#10B981',
      assetDark: '#047857',
      assetBg: '#ECFDF5',
      assetSurface: '#D1FAE5',
      // Liability (You Gave / Maine Diye)
      liabilityPrimary: '#EF4444',
      liabilityDark: '#B91C1C',
      liabilityBg: '#FEF2F2',
      liabilitySurface: '#FEE2E2',
      // Neo-Brutalist Pop Accents
      accentYellow: '#FACC15',
      accentYellowBg: '#FEF9C3',
      accentCyan: '#06B6D4',
      accentPurple: '#8B5CF6',
      // Zero Ceremony Tokens
      zeroObsidian: '#090D16',
      zeroRadiant: '#06B6D4',
      zeroSurface: '#1E293B',
      neutral: '#64748B',
    },
    dark: {
      canvas: '#090D16',
      surface1: '#111827',
      surface2: '#1F2937',
      surfaceMuted: '#374151',
      borderBold: '#38BDF8',
      borderSubtle: '#1E293B',
      borderStrong: '#334155',
      inkPrimary: '#F8FAFC',
      inkSecondary: '#94A3B8',
      inkTertiary: '#64748B',
      brandPrimary: '#6366F1',
      brandHover: '#818CF8',
      brandTint: 'rgba(99, 102, 241, 0.15)',
      // Asset
      assetPrimary: '#34D399',
      assetDark: '#10B981',
      assetBg: 'rgba(5, 150, 105, 0.15)',
      assetSurface: 'rgba(5, 150, 105, 0.25)',
      // Liability
      liabilityPrimary: '#F87171',
      liabilityDark: '#EF4444',
      liabilityBg: 'rgba(239, 68, 68, 0.15)',
      liabilitySurface: 'rgba(239, 68, 68, 0.25)',
      accentYellow: '#FBBF24',
      accentYellowBg: 'rgba(251, 191, 36, 0.15)',
      accentCyan: '#22D3EE',
      accentPurple: '#A78BFA',
      zeroObsidian: '#090D16',
      zeroRadiant: '#06B6D4',
      zeroSurface: '#1E293B',
      neutral: '#94A3B8',
    }
  },
  typography: {
    fontDisplay: 'System',
    fontBody: 'System',
    sizes: {
      displayHero: 36,
      displayLg: 28,
      displayMd: 22,
      headingSm: 18,
      bodyLg: 16,
      bodyMd: 14,
      bodySm: 12,
      bodyXs: 10,
    }
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    touchTarget: 48,
    ctaHeight: 52,
  },
  radius: {
    xs: 4,
    sm: 6,
    md: 10,
    lg: 14,
    xl: 20,
    full: 9999,
  },
  // Neo-Brutalist Tactile Styles
  brutal: {
    border: {
      borderWidth: 2,
      borderColor: '#0F172A',
    },
    borderSm: {
      borderWidth: 1.5,
      borderColor: '#0F172A',
    },
    borderThick: {
      borderWidth: 2.5,
      borderColor: '#0F172A',
    },
    shadowSm: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 3,
    },
    shadow: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 3, height: 3 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 5,
    },
    shadowLg: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 4.5, height: 4.5 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 7,
    },
    card: {
      backgroundColor: '#FFFFFF',
      borderWidth: 2,
      borderColor: '#0F172A',
      borderRadius: 12,
      shadowColor: '#0F172A',
      shadowOffset: { width: 3, height: 3 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 4,
    },
    cardSm: {
      backgroundColor: '#FFFFFF',
      borderWidth: 1.5,
      borderColor: '#0F172A',
      borderRadius: 10,
      shadowColor: '#0F172A',
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 2,
    },
    button: {
      borderWidth: 2,
      borderColor: '#0F172A',
      borderRadius: 10,
      shadowColor: '#0F172A',
      shadowOffset: { width: 2.5, height: 2.5 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 3,
    }
  }
} as const;

export type ThemeColors = typeof theme.colors.light;
