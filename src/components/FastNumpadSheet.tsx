/**
 * KhataCircle — Fast Numpad Sheet Component
 * Ergonomic, compact single-thumb numeric entry optimized for mobile screens.
 * Features quick-add chips, clean 3x4 number grid, and direct save action.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';

interface FastNumpadSheetProps {
  amountString: string;
  onChangeAmount: (val: string) => void;
  onSave: () => void;
  saveLabel?: string;
  isSubmitting?: boolean;
  onHideKeypad?: () => void;
  quickAmounts?: number[];
}

export const FastNumpadSheet: React.FC<FastNumpadSheetProps> = ({
  amountString,
  onChangeAmount,
  onSave,
  saveLabel = 'Save Record',
  isSubmitting = false,
  onHideKeypad,
  quickAmounts,
}) => {
  const { colors } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);

  const handleDigit = (digit: string) => {
    if (digit === '.') {
      if (amountString.includes('.')) return;
      onChangeAmount((amountString || '0') + '.');
      return;
    }

    if (amountString === '0' || amountString === '') {
      onChangeAmount(digit);
      return;
    }

    // Limit decimal places to 2
    if (amountString.includes('.')) {
      const parts = amountString.split('.');
      if (parts[1] && parts[1].length >= 2) return;
    }

    // Cap at reasonable max length
    if (amountString.length >= 8) return;

    onChangeAmount(amountString + digit);
  };

  const handleBackspace = () => {
    if (amountString.length <= 1) {
      onChangeAmount('0');
    } else {
      onChangeAmount(amountString.slice(0, -1));
    }
  };

  const handleQuickAdd = (addRupees: number) => {
    const current = parseFloat(amountString || '0') || 0;
    const next = current + addRupees;
    onChangeAmount(next.toString());
  };

  const numpadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['.', '0', '⌫'],
  ];

  const parsedAmount = parseFloat(amountString || '0') || 0;

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: bottomInset + 4,
          backgroundColor: colors.surface1,
          borderTopColor: colors.borderSubtle,
        },
      ]}
    >
      {/* Quick Chips Row (Frequent Amounts or +₹100/+₹500/+₹1,000 + Clear + Hide) */}
      <View style={styles.chipRow}>
        {quickAmounts && quickAmounts.length > 0 ? (
          quickAmounts.slice(0, 3).map((amt) => (
            <TouchableOpacity
              key={`qa_${amt}`}
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => onChangeAmount(amt.toString())}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]} numberOfLines={1}>
                ₹{amt.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>
          ))
        ) : (
          <>
            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => handleQuickAdd(100)}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+₹100</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => handleQuickAdd(500)}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+₹500</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => handleQuickAdd(1000)}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+₹1,000</Text>
            </TouchableOpacity>
          </>
        )}
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: colors.liabilityBg, borderColor: colors.borderSubtle }]}
          onPress={() => onChangeAmount('0')}
          activeOpacity={0.6}
        >
          <Text style={[styles.chipText, { color: colors.liabilityPrimary }]}>Clear</Text>
        </TouchableOpacity>
        {onHideKeypad ? (
          <TouchableOpacity
            style={[
              styles.chip,
              {
                flex: 0,
                paddingHorizontal: 12,
                backgroundColor: colors.brandTint,
                borderColor: `${colors.brandPrimary}45`,
              },
            ]}
            onPress={onHideKeypad}
            activeOpacity={0.6}
            accessibilityLabel="Hide keypad"
          >
            <Text style={[styles.chipText, { color: colors.brandPrimary, fontSize: 15 }]}>▾</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Compact 3x4 Number Grid */}
      <View style={styles.grid}>
        {numpadRows.map((row, rIdx) => (
          <View key={rIdx} style={styles.row}>
            {row.map((btn) => {
              const isBackspace = btn === '⌫';
              return (
                <TouchableOpacity
                  key={btn}
                  style={[
                    styles.button,
                    {
                      backgroundColor: isBackspace ? colors.liabilityBg : colors.surface2,
                      borderColor: isBackspace ? `${colors.liabilityPrimary}35` : colors.borderSubtle,
                    },
                  ]}
                  onPress={() => (isBackspace ? handleBackspace() : handleDigit(btn))}
                  activeOpacity={0.5}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      { color: isBackspace ? colors.liabilityPrimary : colors.inkPrimary },
                    ]}
                  >
                    {btn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Primary Save Action Button */}
      <TouchableOpacity
        style={[
          styles.saveButton,
          { backgroundColor: colors.brandPrimary },
          parsedAmount <= 0 && styles.saveButtonDisabled,
        ]}
        disabled={parsedAmount <= 0 || isSubmitting}
        onPress={onSave}
        activeOpacity={0.8}
      >
        <Text style={styles.saveButtonText}>
          {isSubmitting ? 'Saving...' : `${saveLabel} • ₹${parsedAmount.toFixed(2)}`}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 6,
  },
  chipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 5,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipClear: {
    backgroundColor: '#FEE2E2',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextClear: {
    color: '#DC2626',
    fontWeight: '700',
  },
  grid: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 5,
  },
  button: {
    flex: 1,
    height: 42,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  buttonText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionButtonText: {
    fontSize: 18,
    color: '#475569',
  },
  saveButton: {
    height: 44,
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  saveButtonDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
