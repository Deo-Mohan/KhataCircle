/**
 * KhataCircle — Neo-Brutalist Design System Tokens
 * Bold high-contrast outlines, tactile offset drop shadows, punchy colors,
 * clean typography, and zero dead whitespace.
 */

export type ThemeMode = 'light' | 'walnut' | 'dark' | 'dim' | 'pastel';

export interface ThemePalette {
  canvas: string;
  surface1: string;
  surface2: string;
  surfaceMuted: string;
  borderBold: string;
  borderSubtle: string;
  borderStrong: string;
  inkPrimary: string;
  inkSecondary: string;
  inkTertiary: string;
  brandPrimary: string;
  brandHover: string;
  brandTint: string;
  assetPrimary: string;
  assetDark: string;
  assetBg: string;
  assetSurface: string;
  liabilityPrimary: string;
  liabilityDark: string;
  liabilityBg: string;
  liabilitySurface: string;
  accentYellow: string;
  accentYellowBg: string;
  accentCyan: string;
  accentPurple: string;
  zeroObsidian: string;
  zeroRadiant: string;
  zeroSurface: string;
  neutral: string;
}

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
      // Pop Accents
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
    walnut: {
      canvas: '#F9EBDE', // Linen warm paper background
      surface1: '#FFFDF9', // Warm ivory surface
      surface2: '#F1DFCE', // Warm sand surface
      surfaceMuted: '#E6CEBA',
      borderBold: '#815854', // Walnut ink border
      borderSubtle: '#DFC7B4',
      borderStrong: '#6B4541', // Deep Walnut
      inkPrimary: '#4A2E2B', // Deep Espresso-Walnut
      inkSecondary: '#815854', // Walnut (5.19:1 AA contrast on Linen)
      inkTertiary: '#9E7672',
      brandPrimary: '#815854', // Walnut primary action & accent
      brandHover: '#6B4541',
      brandTint: '#F3E1D3',
      // Asset
      assetPrimary: '#10B981',
      assetDark: '#047857',
      assetBg: '#ECFDF5',
      assetSurface: '#D1FAE5',
      // Liability
      liabilityPrimary: '#EF4444',
      liabilityDark: '#B91C1C',
      liabilityBg: '#FEF2F2',
      liabilitySurface: '#FEE2E2',
      // Warm Paper & Ink Accents
      accentYellow: '#F3E1D3',
      accentYellowBg: '#F9EBDE',
      accentCyan: '#06B6D4',
      accentPurple: '#815854',
      zeroObsidian: '#2C1B19',
      zeroRadiant: '#D97706',
      zeroSurface: '#3E2723',
      neutral: '#815854',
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
    },
    dim: {
      canvas: '#16181D',
      surface1: '#1E2128',
      surface2: '#262A33',
      surfaceMuted: '#303540',
      borderBold: '#434B59',
      borderSubtle: '#282C35',
      borderStrong: '#383E4B',
      inkPrimary: '#B6BCC6',
      inkSecondary: '#848B98',
      inkTertiary: '#5F6673',
      brandPrimary: '#575F7A',
      brandHover: '#666F8C',
      brandTint: 'rgba(87, 95, 122, 0.15)',
      // Very soft muted Sage (Got)
      assetPrimary: '#4F7A68',
      assetDark: '#436959',
      assetBg: 'rgba(79, 122, 104, 0.12)',
      assetSurface: 'rgba(79, 122, 104, 0.18)',
      // Very soft muted Dusty Rose (Gave)
      liabilityPrimary: '#915A5A',
      liabilityDark: '#7D4D4D',
      liabilityBg: 'rgba(145, 90, 90, 0.12)',
      liabilitySurface: 'rgba(145, 90, 90, 0.18)',
      accentYellow: '#9E8452',
      accentYellowBg: 'rgba(158, 132, 82, 0.12)',
      accentCyan: '#547D85',
      accentPurple: '#746B91',
      zeroObsidian: '#16181D',
      zeroRadiant: '#547D85',
      zeroSurface: '#242832',
      neutral: '#7E8591',
    },
    pastel: {
      canvas: '#FAF7F2', // Warm Ivory
      surface1: '#FFFFFF', // Crisp White
      surface2: '#F3F0FF', // Soft Lavender surface
      surfaceMuted: '#E0E7FF',
      borderBold: '#4338CA', // Cobalt Indigo
      borderSubtle: '#E5E0F5',
      borderStrong: '#6366F1',
      inkPrimary: '#1E1B4B', // Deep Indigo Ink
      inkSecondary: '#475569',
      inkTertiary: '#64748B',
      // 1. Cobalt Indigo (Primary Actions)
      brandPrimary: '#4338CA',
      brandHover: '#3730A3',
      brandTint: '#EEF2FF',
      // 2. Teal Mint (Got / Receive)
      assetPrimary: '#0D9488',
      assetDark: '#0F766E',
      assetBg: '#F0FDFA',
      assetSurface: '#CCFBF1',
      // 3. Warm Coral (Gave / Pay)
      liabilityPrimary: '#E11D48',
      liabilityDark: '#BE123C',
      liabilityBg: '#FFF1F2',
      liabilitySurface: '#FFE4E6',
      // 4. Marigold Amber & 5. Sky / Lavender Accents
      accentYellow: '#D97706',
      accentYellowBg: '#FEF3C7',
      accentCyan: '#0284C7',
      accentPurple: '#7C3AED',
      zeroObsidian: '#1E1B4B',
      zeroRadiant: '#0D9488',
      zeroSurface: '#312E81',
      neutral: '#64748B',
    }
  },
  typography: {
    fontDisplay: 'Fraunces_700Bold',
    fontBody: 'Inter_400Regular',
    fonts: {
      headingRegular: 'Fraunces_400Regular',
      headingSemiBold: 'Fraunces_600SemiBold',
      headingBold: 'Fraunces_700Bold',
      headingExtraBold: 'Fraunces_800ExtraBold',
      bodyRegular: 'Inter_400Regular',
      bodyMedium: 'Inter_500Medium',
      bodySemiBold: 'Inter_600SemiBold',
      bodyBold: 'Inter_700Bold',
      bodyExtraBold: 'Inter_800ExtraBold',
    },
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
  // Neo-Brutalist / Tactile Styles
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

export function getThemePalette(mode: ThemeMode): ThemePalette {
  if (mode === 'pastel') return theme.colors.pastel;
  if (mode === 'dim') return theme.colors.dim;
  if (mode === 'dark') return theme.colors.dark;
  if (mode === 'walnut') return theme.colors.walnut;
  return theme.colors.light;
}

export type ThemeColors = ThemePalette;
