/**
 * KhataCircle — Frequent Amount Suggestions Chips
 * Displays up to 3 clickable money chips based on the user's most frequently logged amounts.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FrequentAmountSuggestion } from '../services/NoteSuggestionService';
import { useApp } from '../context/AppContext';
import { getCurrencySymbol } from '../utils/money';

interface FrequentAmountSuggestionsProps {
  suggestions: FrequentAmountSuggestion[];
  currentAmountStr: string;
  onSelect: (amount: number) => void;
  centered?: boolean;
}

function formatCompactChipAmount(amount: number): string {
  const sym = getCurrencySymbol();
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.001;
  return isWhole
    ? `${sym}${Math.round(amount).toLocaleString()}`
    : `${sym}${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const FrequentAmountSuggestions: React.FC<FrequentAmountSuggestionsProps> = ({
  suggestions,
  currentAmountStr,
  onSelect,
  centered = false,
}) => {
  const { colors } = useApp();

  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  const parsedCurrent = parseFloat(currentAmountStr || '0') || 0;

  return (
    <View style={[styles.container, centered && styles.containerCentered]}>
      <Text style={[styles.label, { color: colors.inkTertiary }, centered && styles.labelCentered]}>
        FREQUENT AMOUNTS
      </Text>
      <View style={[styles.chipsRow, centered && styles.chipsRowCentered]}>
        {suggestions.map((item) => {
          const isSelected = parsedCurrent > 0 && Math.abs(parsedCurrent - item.amount) < 0.005;
          return (
            <TouchableOpacity
              key={item.amount}
              style={[
                styles.chip,
                {
                  backgroundColor: isSelected ? colors.brandPrimary : colors.brandTint,
                  borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}
              onPress={() => onSelect(item.amount)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: isSelected ? '#FFFFFF' : colors.brandPrimary },
                ]}
                numberOfLines={1}
              >
                {formatCompactChipAmount(item.amount)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
  },
  containerCentered: {
    alignItems: 'center',
  },
  label: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  labelCentered: {
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipsRowCentered: {
    justifyContent: 'center',
  },
  chip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
