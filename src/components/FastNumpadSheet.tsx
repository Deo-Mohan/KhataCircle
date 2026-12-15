/**
 * KhataCircle — Fast Numpad Sheet Component
 * Ergonomic, compact single-thumb numeric entry optimized for mobile screens.
 * Features quick-add chips, clean 3x4 number grid, and direct save action.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { getCurrencySymbol, formatCurrency } from '../utils/money';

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

  const [pendingLeft, setPendingLeft] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<'+' | '-' | '×' | null>(null);
  const [resetOnNextDigit, setResetOnNextDigit] = useState(false);

  const formatCalcResult = (val: number): string => {
    const safe = Math.max(0, Math.round(val * 100) / 100);
    return Number.isInteger(safe) ? safe.toString() : safe.toFixed(2).replace(/\.?0+$/, '');
  };

  const evaluatePending = (left: number, op: '+' | '-' | '×', right: number): number => {
    if (op === '+') return left + right;
    if (op === '-') return Math.max(0, left - right);
    return left * right;
  };

  const handleDigit = (digit: string) => {
    if (resetOnNextDigit) {
      setResetOnNextDigit(false);
      onChangeAmount(digit === '.' ? '0.' : digit);
      return;
    }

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

  const handleOperator = (op: '+' | '-' | '×') => {
    const current = parseFloat(amountString || '0') || 0;
    if (pendingLeft !== null && pendingOp && !resetOnNextDigit) {
      const res = evaluatePending(pendingLeft, pendingOp, current);
      onChangeAmount(formatCalcResult(res));
      setPendingLeft(res);
    } else {
      setPendingLeft(current);
    }
    setPendingOp(op);
    setResetOnNextDigit(true);
  };

  const handleEquals = () => {
    if (pendingLeft === null || !pendingOp) return;
    const current = parseFloat(amountString || '0') || 0;
    const res = evaluatePending(pendingLeft, pendingOp, current);
    onChangeAmount(formatCalcResult(res));
    setPendingLeft(null);
    setPendingOp(null);
    setResetOnNextDigit(true);
  };

  const handleClear = () => {
    setPendingLeft(null);
    setPendingOp(null);
    setResetOnNextDigit(false);
    onChangeAmount('0');
  };

  const handleBackspace = () => {
    if (resetOnNextDigit) {
      setResetOnNextDigit(false);
    }
    if (amountString.length <= 1) {
      onChangeAmount('0');
    } else {
      onChangeAmount(amountString.slice(0, -1));
    }
  };

  const handleQuickAdd = (addRupees: number) => {
    const current = parseFloat(amountString || '0') || 0;
    const next = current + addRupees;
    onChangeAmount(formatCalcResult(next));
  };

  const numpadRows = [
    ['1', '2', '3', '+'],
    ['4', '5', '6', '-'],
    ['7', '8', '9', '×'],
    ['.', '0', '⌫', '='],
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
                {getCurrencySymbol()}{amt.toLocaleString()}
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
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+{getCurrencySymbol()}100</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => handleQuickAdd(500)}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+{getCurrencySymbol()}500</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: colors.brandTint, borderColor: `${colors.brandPrimary}45` },
              ]}
              onPress={() => handleQuickAdd(1000)}
              activeOpacity={0.6}
            >
              <Text style={[styles.chipText, { color: colors.brandPrimary }]}>+{getCurrencySymbol()}1,000</Text>
            </TouchableOpacity>
          </>
        )}
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: colors.liabilityBg, borderColor: colors.borderSubtle }]}
          onPress={handleClear}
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

      {/* Active Calculator Expression Pill */}
      {pendingLeft !== null && pendingOp && (
        <View style={[styles.calcExprRow, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.calcExprText, { color: colors.inkSecondary }]} numberOfLines={1}>
            {formatCalcResult(pendingLeft)} {pendingOp} {resetOnNextDigit ? '' : amountString}
          </Text>
          <Text style={[styles.calcExprHint, { color: colors.brandPrimary }]}>Tap = to apply</Text>
        </View>
      )}

      {/* Compact 4x4 Calculator & Number Grid */}
      <View style={styles.grid}>
        {numpadRows.map((row, rIdx) => (
          <View key={rIdx} style={styles.row}>
            {row.map((btn) => {
              const isBackspace = btn === '⌫';
              const isOp = btn === '+' || btn === '-' || btn === '×';
              const isEquals = btn === '=';
              const isActiveOp = isOp && pendingOp === btn;

              return (
                <TouchableOpacity
                  key={btn}
                  style={[
                    styles.button,
                    {
                      backgroundColor: isEquals
                        ? pendingOp
                          ? colors.assetPrimary
                          : colors.brandPrimary
                        : isActiveOp
                        ? colors.brandPrimary
                        : isOp
                        ? colors.brandTint
                        : isBackspace
                        ? colors.liabilityBg
                        : colors.surface2,
                      borderColor: isEquals
                        ? pendingOp
                          ? colors.assetPrimary
                          : colors.brandPrimary
                        : isOp
                        ? `${colors.brandPrimary}45`
                        : isBackspace
                        ? `${colors.liabilityPrimary}35`
                        : colors.borderSubtle,
                    },
                  ]}
                  onPress={() => {
                    if (isBackspace) handleBackspace();
                    else if (isOp) handleOperator(btn as '+' | '-' | '×');
                    else if (isEquals) handleEquals();
                    else handleDigit(btn);
                  }}
                  activeOpacity={0.5}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      {
                        color: isEquals || isActiveOp
                          ? '#FFFFFF'
                          : isOp
                          ? colors.brandPrimary
                          : isBackspace
                          ? colors.liabilityPrimary
                          : colors.inkPrimary,
                      },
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
        onPress={() => {
          if (pendingLeft !== null && pendingOp) {
            handleEquals();
          } else {
            onSave();
          }
        }}
        activeOpacity={0.8}
      >
        <Text style={styles.saveButtonText}>
          {isSubmitting ? 'Saving...' : `${saveLabel} • ${formatCurrency(parsedAmount)}`}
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
  calcExprRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 6,
  },
  calcExprText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  calcExprHint: {
    fontSize: 11,
    fontWeight: '700',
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
