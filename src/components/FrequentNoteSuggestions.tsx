/**
 * KhataCircle — Frequent Note Suggestions Chips
 * Displays up to 3 clickable note chips when a user has logged a note > 5 times.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FrequentNoteSuggestion } from '../services/NoteSuggestionService';

interface FrequentNoteSuggestionsProps {
  suggestions: FrequentNoteSuggestion[];
  currentValue: string;
  onSelect: (note: string) => void;
}

export const FrequentNoteSuggestions: React.FC<FrequentNoteSuggestionsProps> = ({
  suggestions,
  currentValue,
  onSelect,
}) => {
  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  const normalizedCurrent = currentValue.trim().toLowerCase().replace(/\s+/g, ' ');

  return (
    <View style={styles.container}>
      <Text style={styles.label}>SUGGESTIONS</Text>
      <View style={styles.chipsRow}>
        {suggestions.map((item) => {
          const isSelected = normalizedCurrent === item.note.toLowerCase();
          return (
            <TouchableOpacity
              key={item.note.toLowerCase()}
              style={[styles.chip, isSelected && styles.chipActive]}
              onPress={() => onSelect(item.note)}
              activeOpacity={0.75}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextActive]} numberOfLines={1}>
                {item.note}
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
    marginTop: 8,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
    maxWidth: '48%',
  },
  chipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338CA',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
});
