/**
 * KhataCircle — Payment App / Method Selector & SVG Badges
 * Lets users tag transactions and group expenses with the exact payment app used
 * (PhonePe, GPay, Paytm, BHIM, CRED, Amazon Pay, Cash, Bank / Card).
 */

import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useApp } from '../context/AppContext';

export type PaymentAppId =
  | 'phonepe'
  | 'gpay'
  | 'paytm'
  | 'bhim'
  | 'cred'
  | 'amazonpay'
  | 'cash'
  | 'bank';

export interface PaymentAppOption {
  id: PaymentAppId;
  label: string;
  accent: string;
}

export const PAYMENT_APP_OPTIONS: PaymentAppOption[] = [
  { id: 'cash', label: 'Cash', accent: '#10B981' },
  { id: 'gpay', label: 'GPay', accent: '#1A73E8' },
  { id: 'phonepe', label: 'PhonePe', accent: '#5F259F' },
  { id: 'paytm', label: 'Paytm', accent: '#00BAF2' },
  { id: 'bhim', label: 'BHIM', accent: '#F47920' },
  { id: 'cred', label: 'CRED', accent: '#1F2937' },
  { id: 'amazonpay', label: 'Amazon Pay', accent: '#FF9900' },
  { id: 'bank', label: 'Bank / Card', accent: '#6366F1' },
];

const VIA_PREFIX_REGEX = /^\[via ([^\]]+)\]\s*/i;
const TIME_PREFIX_REGEX = /^\[time ([^\]]+)\]\s*/i;

export function extractTransactionMetaFromNote(rawNote?: string): {
  paymentApp: PaymentAppId | null;
  txTime: string | null;
  cleanText: string;
} {
  if (!rawNote) return { paymentApp: null, txTime: null, cleanText: '' };
  let remaining = rawNote;
  let paymentApp: PaymentAppId | null = null;
  let txTime: string | null = null;

  for (let i = 0; i < 2; i++) {
    const viaMatch = remaining.match(VIA_PREFIX_REGEX);
    if (viaMatch) {
      const label = (viaMatch[1] || '').trim().toLowerCase();
      const found = PAYMENT_APP_OPTIONS.find(
        (opt) => opt.label.toLowerCase() === label || opt.id === label
      );
      if (found) paymentApp = found.id;
      remaining = remaining.replace(VIA_PREFIX_REGEX, '');
      continue;
    }
    const timeMatch = remaining.match(TIME_PREFIX_REGEX);
    if (timeMatch) {
      txTime = (timeMatch[1] || '').trim() || null;
      remaining = remaining.replace(TIME_PREFIX_REGEX, '');
      continue;
    }
    break;
  }

  return {
    paymentApp,
    txTime,
    cleanText: remaining,
  };
}

export function applyTransactionMetaToNote(
  cleanText: string,
  paymentApp: PaymentAppId | null,
  txTime: string | null
): string {
  let trimmed = cleanText;
  while (VIA_PREFIX_REGEX.test(trimmed) || TIME_PREFIX_REGEX.test(trimmed)) {
    trimmed = trimmed.replace(VIA_PREFIX_REGEX, '').replace(TIME_PREFIX_REGEX, '');
  }
  trimmed = trimmed.trim();

  const prefixes: string[] = [];
  if (paymentApp) {
    const opt = PAYMENT_APP_OPTIONS.find((o) => o.id === paymentApp);
    if (opt) prefixes.push(`[via ${opt.label}]`);
  }
  if (txTime && txTime.trim()) {
    prefixes.push(`[time ${txTime.trim()}]`);
  }

  if (prefixes.length === 0) return trimmed;
  return trimmed ? `${prefixes.join(' ')} ${trimmed}` : prefixes.join(' ');
}

export function extractPaymentAppFromNote(rawNote?: string): {
  paymentApp: PaymentAppId | null;
  cleanText: string;
} {
  const { paymentApp, cleanText } = extractTransactionMetaFromNote(rawNote);
  return { paymentApp, cleanText };
}

export function applyPaymentAppToNote(
  cleanText: string,
  paymentApp: PaymentAppId | null
): string {
  const existingTime = extractTransactionMetaFromNote(cleanText).txTime;
  return applyTransactionMetaToNote(cleanText, paymentApp, existingTime);
}

export const PaymentAppIcon: React.FC<{ id: PaymentAppId; size?: number }> = ({
  id,
  size = 20,
}) => {
  switch (id) {
    case 'phonepe':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={11} fill="#5F259F" />
          <SvgText
            x={12}
            y={16}
            fontSize={13}
            fontWeight="800"
            fill="#FFFFFF"
            textAnchor="middle"
          >
            पे
          </SvgText>
        </Svg>
      );
    case 'gpay':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={11} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1} />
          <Path
            d="M17.6 12.2c0-.4-.04-.8-.1-1.2H12v2.3h3.15c-.14.74-.56 1.37-1.2 1.79v1.49h1.94c1.13-1.04 1.71-2.58 1.71-4.38z"
            fill="#4285F4"
          />
          <Path
            d="M12 18c1.62 0 2.98-.54 3.97-1.46l-1.94-1.49c-.54.36-1.22.58-2.03.58-1.56 0-2.88-1.05-3.35-2.47H6.64v1.54C7.63 16.67 9.66 18 12 18z"
            fill="#34A853"
          />
          <Path
            d="M8.65 13.16a3.58 3.58 0 0 1 0-2.32V9.3H6.64a6.01 6.01 0 0 0 0 5.4l2.01-1.54z"
            fill="#FBBC05"
          />
          <Path
            d="M12 8.37c.88 0 1.67.3 2.29.9l1.72-1.72C14.97 6.58 13.62 6 12 6 9.66 6 7.63 7.33 6.64 9.3l2.01 1.54C9.12 9.42 10.44 8.37 12 8.37z"
            fill="#EA4335"
          />
        </Svg>
      );
    case 'paytm':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={1} y={1} width={22} height={22} rx={6} fill="#002970" />
          <Rect x={1} y={15} width={22} height={8} rx={4} fill="#00BAF2" />
          <SvgText
            x={12}
            y={12.5}
            fontSize={7.2}
            fontWeight="800"
            fill="#FFFFFF"
            textAnchor="middle"
          >
            Paytm
          </SvgText>
        </Svg>
      );
    case 'bhim':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={11} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1} />
          <Path d="M10 6l5.5 6L10 18l2.2-6L10 6z" fill="#F47920" />
          <Path d="M13 6l5.5 6L13 18l2.2-6L13 6z" fill="#008940" />
        </Svg>
      );
    case 'cred':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={1} y={1} width={22} height={22} rx={6} fill="#111827" />
          <Path
            d="M12 4.5L18 7v5c0 3.7-2.6 6.8-6 7.8-3.4-1-6-4.1-6-7.8V7l6-2.5z"
            stroke="#F9FAFB"
            strokeWidth={1.6}
            fill="none"
          />
          <SvgText
            x={12}
            y={14.5}
            fontSize={7}
            fontWeight="800"
            fill="#F9FAFB"
            textAnchor="middle"
          >
            C
          </SvgText>
        </Svg>
      );
    case 'amazonpay':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={1} y={1} width={22} height={22} rx={6} fill="#232F3E" />
          <SvgText
            x={12}
            y={13.5}
            fontSize={10.5}
            fontWeight="800"
            fill="#FFFFFF"
            textAnchor="middle"
          >
            a
          </SvgText>
          <Path
            d="M6.5 16.5c3.2 2.2 7.8 2.2 11 0"
            stroke="#FF9900"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      );
    case 'cash':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={1} y={1} width={22} height={22} rx={6} fill="#10B981" />
          <Rect x={5} y={7.5} width={14} height={9} rx={2} stroke="#FFFFFF" strokeWidth={1.5} fill="none" />
          <Circle cx={12} cy={12} r={2.2} fill="#FFFFFF" />
        </Svg>
      );
    case 'bank':
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={1} y={1} width={22} height={22} rx={6} fill="#6366F1" />
          <Path
            d="M12 5.5L5.5 9h13L12 5.5zM7 10.5v5.5m3.3-5.5v5.5m3.4-5.5v5.5m3.3-5.5v5.5M5.5 17.5h13"
            stroke="#FFFFFF"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      );
  }
};

interface PaymentAppSelectorProps {
  selectedApp: PaymentAppId | null;
  onSelect: (appId: PaymentAppId | null) => void;
  label?: string;
}

export const PaymentAppSelector: React.FC<PaymentAppSelectorProps> = ({
  selectedApp,
  onSelect,
  label = 'Paid / Received Via (Optional)',
}) => {
  const { colors } = useApp();

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>{label}</Text>
        {selectedApp ? (
          <TouchableOpacity onPress={() => onSelect(null)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Text style={[styles.clearText, { color: colors.brandPrimary }]}>Clear</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollRow}
      >
        {PAYMENT_APP_OPTIONS.map((opt) => {
          const active = selectedApp === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => onSelect(active ? null : opt.id)}
              activeOpacity={0.75}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.brandTint : colors.surface1,
                  borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}
            >
              <PaymentAppIcon id={opt.id} size={20} />
              <Text
                style={[
                  styles.chipLabel,
                  {
                    color: active ? colors.brandPrimary : colors.inkPrimary,
                    fontWeight: active ? '700' : '600',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipLabel: {
    fontSize: 12.5,
  },
});
