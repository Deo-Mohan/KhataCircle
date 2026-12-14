/**
 * KhataCircle — Payment Mode Breakdown Card
 * Aggregates transactions or group expenses by tagged payment app
 * (Cash, GPay, PhonePe, Paytm, BHIM, CRED, Amazon Pay, Bank / Card).
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/money';
import {
  PaymentAppIcon,
  PAYMENT_APP_OPTIONS,
  PaymentAppId,
  extractTransactionMetaFromNote,
} from './PaymentAppSelector';

interface PaymentModeBreakdownCardProps {
  entries: Array<{ rawText?: string; amount: number }>;
}

const MODE_COLORS: Record<PaymentAppId | 'untagged', string> = {
  cash: '#16A34A',
  gpay: '#4285F4',
  phonepe: '#5F259F',
  paytm: '#00BAF2',
  bhim: '#EA580C',
  cred: '#0F172A',
  amazonpay: '#FF9900',
  bank: '#4F46E5',
  untagged: '#94A3B8',
};

export const PaymentModeBreakdownCard: React.FC<PaymentModeBreakdownCardProps> = ({ entries }) => {
  const { colors, isDarkMode } = useApp();

  const breakdown = useMemo(() => {
    const buckets = new Map<PaymentAppId | 'untagged', { amount: number; count: number }>();
    let total = 0;

    for (const entry of entries) {
      const amt = Number(entry.amount) || 0;
      if (amt <= 0) continue;
      const appId = extractTransactionMetaFromNote(entry.rawText).paymentApp || 'untagged';
      const prev = buckets.get(appId) || { amount: 0, count: 0 };
      prev.amount += amt;
      prev.count += 1;
      buckets.set(appId, prev);
      total += amt;
    }

    if (total <= 0 || buckets.size === 0) return [];

    // Hide if 100% untagged so we don't clutter ledgers with no payment tags
    if (buckets.size === 1 && buckets.has('untagged')) return [];

    return Array.from(buckets.entries())
      .map(([id, data]) => {
        const opt = id === 'untagged' ? null : PAYMENT_APP_OPTIONS.find((o) => o.id === id);
        return {
          id,
          label: opt ? opt.label : 'Untagged',
          amount: data.amount,
          count: data.count,
          pct: Math.round((data.amount / total) * 100),
          barColor:
            id === 'cred' && isDarkMode
              ? '#94A3B8'
              : MODE_COLORS[id] || colors.brandPrimary,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [entries, colors.brandPrimary, isDarkMode]);

  if (breakdown.length === 0) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.inkPrimary }]}>By Payment Mode</Text>
        <View style={[styles.tag, { backgroundColor: colors.brandTint }]}>
          <Text style={[styles.tagText, { color: colors.brandPrimary }]}>
            {breakdown.length} {breakdown.length === 1 ? 'mode' : 'modes'}
          </Text>
        </View>
      </View>

      <View style={styles.list}>
        {breakdown.map((row) => (
          <View key={row.id} style={styles.rowWrap}>
            <View style={styles.rowTop}>
              <View style={styles.leftCol}>
                {row.id !== 'untagged' ? (
                  <PaymentAppIcon id={row.id} size={18} />
                ) : (
                  <View style={[styles.untaggedDot, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                    <Text style={{ fontSize: 10, color: colors.inkTertiary }}>•</Text>
                  </View>
                )}
                <Text style={[styles.label, { color: colors.inkPrimary }]}>{row.label}</Text>
                <Text style={[styles.countText, { color: colors.inkTertiary }]}>
                  ({row.count})
                </Text>
              </View>
              <Text style={[styles.amountText, { color: colors.inkPrimary }]}>
                {formatCurrency(row.amount)}{' '}
                <Text style={[styles.pctText, { color: colors.inkSecondary }]}>• {row.pct}%</Text>
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surface2 }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.max(4, row.pct)}%`,
                    backgroundColor: row.barColor,
                  },
                ]}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  list: {
    gap: 11,
  },
  rowWrap: {
    gap: 5,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  untaggedDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  countText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  amountText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  pctText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
