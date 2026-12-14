/**
 * KhataCircle — Quick Date & Payment-Mode Filter Bar
 * Shared horizontal chip bar for filtering Customer Khata & Circle Expense timelines.
 */

import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useApp } from '../context/AppContext';
import { extractPaymentAppFromNote } from './PaymentAppSelector';

export type QuickDateFilter = 'all' | 'this_month';
export type QuickPaymentFilter = 'all' | 'cash' | 'upi';

interface LedgerQuickFilterBarProps {
  dateFilter: QuickDateFilter;
  paymentFilter: QuickPaymentFilter;
  onChangeDateFilter: (next: QuickDateFilter) => void;
  onChangePaymentFilter: (next: QuickPaymentFilter) => void;
  contentPaddingHorizontal?: number;
}

export function filterLedgerItemsByQuickFilters<T>(
  items: T[],
  getDate: (item: T) => string,
  getNote: (item: T) => string | undefined | null,
  dateFilter: QuickDateFilter,
  paymentFilter: QuickPaymentFilter
): T[] {
  if (dateFilter === 'all' && paymentFilter === 'all') {
    return items;
  }

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  return items.filter((item) => {
    if (dateFilter === 'this_month') {
      const dateStr = getDate(item) || '';
      if (!dateStr.startsWith(currentMonthPrefix)) {
        return false;
      }
    }

    if (paymentFilter !== 'all') {
      const parsed = extractPaymentAppFromNote(getNote(item) || '');
      if (paymentFilter === 'cash' && parsed.paymentApp !== 'cash') {
        return false;
      }
      if (paymentFilter === 'upi' && (!parsed.paymentApp || parsed.paymentApp === 'cash')) {
        return false;
      }
    }

    return true;
  });
}

export const LedgerQuickFilterBar: React.FC<LedgerQuickFilterBarProps> = ({
  dateFilter,
  paymentFilter,
  onChangeDateFilter,
  onChangePaymentFilter,
  contentPaddingHorizontal = 16,
}) => {
  const { colors, isDarkMode, themeMode, t } = useApp();
  const isAllActive = dateFilter === 'all' && paymentFilter === 'all';

  const renderChip = (label: string, active: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        styles.chip,
        {
          backgroundColor: active
            ? colors.brandPrimary
            : isDarkMode
            ? '#1F2937'
            : colors.surface1,
          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          {
            color: active
              ? themeMode === 'walnut'
                ? colors.canvas
                : '#FFFFFF'
              : colors.inkSecondary,
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.scrollContent, { paddingHorizontal: contentPaddingHorizontal }]}
      style={styles.container}
    >
      {renderChip(t('common.all'), isAllActive, () => {
        onChangeDateFilter('all');
        onChangePaymentFilter('all');
      })}
      {renderChip(t('khata.thisMonth'), dateFilter === 'this_month', () =>
        onChangeDateFilter(dateFilter === 'this_month' ? 'all' : 'this_month')
      )}
      {renderChip(t('customer.cashFilter'), paymentFilter === 'cash', () =>
        onChangePaymentFilter(paymentFilter === 'cash' ? 'all' : 'cash')
      )}
      {renderChip(t('customer.upiFilter'), paymentFilter === 'upi', () =>
        onChangePaymentFilter(paymentFilter === 'upi' ? 'all' : 'upi')
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 10,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
