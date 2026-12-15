import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Circle,
  Path,
  Rect,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  G,
  Text as SvgText,
} from 'react-native-svg';
import { getCurrencySymbol } from '../../utils/money';

interface SignInIllustrationProps {
  width?: number;
  height?: number;
}

export const SignInIllustration: React.FC<SignInIllustrationProps> = ({
  width = 300,
  height = 180,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 200" fill="none">
        <Defs>
          {/* Background Ambient Glow */}
          <RadialGradient id="ambientGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#4F46E5" stopOpacity="0.14" />
            <Stop offset="60%" stopColor="#818CF8" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>

          {/* Central Vault Gradient */}
          <LinearGradient id="vaultGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#4F46E5" />
            <Stop offset="100%" stopColor="#312E81" />
          </LinearGradient>

          {/* Asset Emerald Gradient */}
          <LinearGradient id="emeraldPill" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor="#059669" />
            <Stop offset="100%" stopColor="#10B981" />
          </LinearGradient>

          {/* Coral Pill Gradient */}
          <LinearGradient id="coralPill" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor="#E11D48" />
            <Stop offset="100%" stopColor="#F43F5E" />
          </LinearGradient>

          {/* Card Glass Gradient */}
          <LinearGradient id="glassCard" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <Stop offset="100%" stopColor="#F8FAFC" stopOpacity="0.9" />
          </LinearGradient>

          {/* Gold Accent */}
          <LinearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#F59E0B" />
            <Stop offset="100%" stopColor="#D97706" />
          </LinearGradient>
        </Defs>

        {/* Soft Ambient Background Blur */}
        <Circle cx="170" cy="100" r="95" fill="url(#ambientGlow)" />

        {/* Orbit Rings / Connective Paths */}
        <Circle
          cx="170"
          cy="100"
          r="82"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          strokeDasharray="4 6"
          strokeOpacity="0.6"
        />
        <Circle
          cx="170"
          cy="100"
          r="54"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="3 5"
          strokeOpacity="0.5"
        />

        {/* Dynamic Curved Connection Waves */}
        <Path
          d="M 40,65 C 90,40 130,70 170,100 C 210,130 250,150 300,125"
          stroke="#6366F1"
          strokeWidth="2.5"
          strokeOpacity="0.25"
          strokeLinecap="round"
        />
        <Path
          d="M 60,140 C 110,165 140,130 170,100 C 200,70 240,50 280,75"
          stroke="#10B981"
          strokeWidth="2"
          strokeOpacity="0.3"
          strokeLinecap="round"
        />

        {/* Floating Node 1: Left Top — Personal Khata / Instant Sync */}
        <G transform="translate(24, 38)">
          <Rect
            x="0"
            y="0"
            width="106"
            height="34"
            rx="10"
            fill="url(#glassCard)"
            stroke="#E2E8F0"
            strokeWidth="1.2"
          />
          {/* Status Dot */}
          <Circle cx="16" cy="17" r="5" fill="#10B981" />
          <SvgText
            x="28"
            y="21"
            fill="#0F172A"
            fontSize="10"
            fontWeight="bold"
            fontFamily="System"
          >
            ⚡ Offline First
          </SvgText>
        </G>

        {/* Floating Node 2: Right Top — Group Split Pill */}
        <G transform="translate(210, 42)">
          <Rect
            x="0"
            y="0"
            width="112"
            height="36"
            rx="12"
            fill="url(#glassCard)"
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
          <Circle cx="16" cy="18" r="6" fill="#6366F1" fillOpacity="0.15" />
          <SvgText x="13" y="21" fill="#4F46E5" fontSize="10" fontWeight="bold">👥</SvgText>
          <SvgText
            x="30"
            y="17"
            fill="#334155"
            fontSize="9"
            fontWeight="600"
            fontFamily="System"
          >
            Goa Trip Split
          </SvgText>
          <SvgText
            x="30"
            y="28"
            fill="#059669"
            fontSize="10"
            fontWeight="bold"
            fontFamily="System"
          >
            ₹1,250 / person
          </SvgText>
        </G>

        {/* Floating Node 3: Bottom Left — Personal Customer Ledger Pill */}
        <G transform="translate(30, 126)">
          <Rect
            x="0"
            y="0"
            width="108"
            height="34"
            rx="10"
            fill="url(#glassCard)"
            stroke="#E2E8F0"
            strokeWidth="1.2"
          />
          <Circle cx="15" cy="17" r="5" fill="#EF4444" fillOpacity="0.2" />
          <SvgText x="11" y="21" fill="#EF4444" fontSize="9" fontWeight="bold">↗</SvgText>
          <SvgText
            x="26"
            y="15"
            fill="#64748B"
            fontSize="8.5"
            fontWeight="500"
            fontFamily="System"
          >
            Ramesh Store
          </SvgText>
          <SvgText
            x="26"
            y="26"
            fill="#DC2626"
            fontSize="9.5"
            fontWeight="bold"
            fontFamily="System"
          >
            Gave ₹500
          </SvgText>
        </G>

        {/* Floating Node 4: Bottom Right — Settled Status */}
        <G transform="translate(225, 128)">
          <Rect
            x="0"
            y="0"
            width="90"
            height="30"
            rx="8"
            fill="#ECFDF5"
            stroke="#A7F3D0"
            strokeWidth="1"
          />
          <SvgText
            x="14"
            y="19"
            fill="#047857"
            fontSize="9.5"
            fontWeight="bold"
            fontFamily="System"
          >
            ✓ Settled 100%
          </SvgText>
        </G>

        {/* CENTRAL HERO HUB ICON */}
        {/* Glow rings around central hub */}
        <Circle cx="170" cy="100" r="38" fill="#4F46E5" fillOpacity="0.08" />
        <Circle cx="170" cy="100" r="30" fill="url(#vaultGrad)" />

        {/* Vault Shield / Geometric Hub Symbol */}
        <Path
          d="M 170,86 L 184,93 C 184,105 178,114 170,117 C 162,114 156,105 156,93 Z"
          fill="#FFFFFF"
          fillOpacity="0.95"
        />

        {/* Currency Symbol inside Vault Shield */}
        <SvgText
          x="166.5"
          y="106"
          fill="#4F46E5"
          fontSize="14"
          fontWeight="bold"
          fontFamily="System"
        >
          {getCurrencySymbol()}
        </SvgText>

        {/* Sparkle micro stars */}
        <Path
          d="M 130,42 Q 133,48 139,48 Q 133,48 130,54 Q 127,48 121,48 Q 127,48 130,42 Z"
          fill="#F59E0B"
        />
        <Path
          d="M 216,110 Q 218,114 222,114 Q 218,114 216,118 Q 214,114 210,114 Q 214,114 216,110 Z"
          fill="#6366F1"
        />
        <Circle cx="120" cy="115" r="2" fill="#10B981" />
        <Circle cx="200" cy="70" r="2.5" fill="#F43F5E" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

