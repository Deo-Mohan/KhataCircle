/**
 * KhataCircle — Transaction Filter Modal
 * Allows filtering customer ledger transactions by:
 * 1. Date Range (From Date to To Date)
 * 2. Specific Month
 * 3. Prev Calculated (Shows transactions after the latest 'Calculated Till Here' milestone checkpoint)
 * 4. All (Reset/Show All)
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { CalendarPicker } from './CalendarPicker';
import { getCurrencySymbol } from '../utils/money';
import { PersonalTransaction } from '../types/index';
import { useApp } from '../context/AppContext';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';
import { PastelBackdrop } from './PastelBackdrop';

export type FilterMode = 'all' | 'prev_calculated' | 'month' | 'date_range';
export type TransactionSortBy = 'newest' | 'oldest' | 'highest' | 'lowest';

export interface FilterState {
  mode: FilterMode;
  sortBy?: TransactionSortBy;
  selectedMonth?: string; // YYYY-MM
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

interface TransactionFilterModalProps {
  visible: boolean;
  currentFilter: FilterState;
  transactions: PersonalTransaction[];
  onApply: (filter: FilterState) => void;
  onClose: () => void;
}

export const TransactionFilterModal: React.FC<TransactionFilterModalProps> = ({
  visible,
  currentFilter,
  transactions,
  onApply,
  onClose,
}) => {
  const { colors, isDarkMode, themeMode } = useApp();
  const [selectedMode, setSelectedMode] = useState<FilterMode>(currentFilter.mode);
  const [selectedSort, setSelectedSort] = useState<TransactionSortBy>(currentFilter.sortBy || 'newest');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    currentFilter.selectedMonth || new Date().toISOString().slice(0, 7)
  );
  const [startDate, setStartDate] = useState<string>(
    currentFilter.startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] ||
      ''
  );
  const [endDate, setEndDate] = useState<string>(
    currentFilter.endDate || new Date().toISOString().split('T')[0] || ''
  );

  const [showStartCalendar, setShowStartCalendar] = useState(false);
  const [showEndCalendar, setShowEndCalendar] = useState(false);

  // Find latest calculated transaction
  const latestCalculatedTx = transactions.find((t) => t.isCalculated);

  // Generate available months from transactions or past 6 months
  const availableMonths = React.useMemo(() => {
    const monthsSet = new Set<string>();
    const now = new Date();
    // Default last 6 months
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
      monthsSet.add(key);
    }
    // Also add any month present in transactions
    for (const tx of transactions) {
      if (tx.transactionDate) {
        const key = tx.transactionDate.slice(0, 7);
        if (key.length === 7) monthsSet.add(key);
      }
    }
    return Array.from(monthsSet).sort().reverse();
  }, [transactions]);

  const formatMonthLabel = (yyyyMm: string) => {
    const [y, m] = (yyyyMm || '').split('-');
    const monthNames = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const monthIdx = parseInt(m || '1', 10) - 1;
    return `${monthNames[monthIdx] || m} ${y}`;
  };

  const handleApply = () => {
    onApply({
      mode: selectedMode,
      sortBy: selectedSort,
      selectedMonth: selectedMode === 'month' ? selectedMonth : undefined,
      startDate: selectedMode === 'date_range' ? startDate : undefined,
      endDate: selectedMode === 'date_range' ? endDate : undefined,
    });
    onClose();
  };

  const handleReset = () => {
    setSelectedMode('all');
    setSelectedSort('newest');
    onApply({ mode: 'all', sortBy: 'newest' });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface1,
              borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
              borderWidth: 1,
              overflow: 'hidden',
            },
          ]}
        >
          <PastelBackdrop />
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: colors.borderSubtle,
                backgroundColor: themeMode === 'pastel' ? '#F5F3FF' : 'transparent',
              },
            ]}
          >
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: colors.inkPrimary }]}>Filter Transactions</Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]} numberOfLines={1}>
                Filter ledger entries by milestone, month or date
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surface2 }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.closeBtnText, { color: colors.inkSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Filter Modes */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.inkTertiary }]}>FILTER BY</Text>

              {/* 1. All Transactions */}
              <TouchableOpacity
                style={[
                  styles.modeCard,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  selectedMode === 'all' && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                ]}
                onPress={() => setSelectedMode('all')}
                activeOpacity={0.7}
              >
                <View style={[styles.radioOuter, { borderColor: selectedMode === 'all' ? colors.brandPrimary : colors.inkTertiary }]}>
                  {selectedMode === 'all' && <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />}
                </View>
                <View style={styles.modeInfo}>
                  <Text
                    style={[
                      styles.modeTitle,
                      { color: selectedMode === 'all' ? colors.brandPrimary : colors.inkPrimary },
                    ]}
                  >
                    All Transactions
                  </Text>
                  <Text style={[styles.modeDesc, { color: colors.inkSecondary }]}>Show all recorded entries in full history</Text>
                </View>
              </TouchableOpacity>

              {/* 2. Prev Calculated Checkpoint */}
              <TouchableOpacity
                style={[
                  styles.modeCard,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  selectedMode === 'prev_calculated' && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                  !latestCalculatedTx && styles.modeCardDisabled,
                ]}
                onPress={() => {
                  if (latestCalculatedTx) {
                    setSelectedMode('prev_calculated');
                  }
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.radioOuter, { borderColor: selectedMode === 'prev_calculated' ? colors.brandPrimary : colors.inkTertiary }]}>
                  {selectedMode === 'prev_calculated' && <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />}
                </View>
                <View style={styles.modeInfo}>
                  <View style={styles.badgeRow}>
                    <Text
                      style={[
                        styles.modeTitle,
                        { color: selectedMode === 'prev_calculated' ? colors.brandPrimary : colors.inkPrimary },
                      ]}
                    >
                      ⚡ After Prev Calculated
                    </Text>
                    {latestCalculatedTx ? (
                      <View style={[styles.activeCheckpointBadge, isDarkMode && { backgroundColor: '#3B2E12', borderColor: '#785A1A' }]}>
                        <Text style={[styles.activeCheckpointBadgeText, isDarkMode && { color: '#FDE68A' }]}>Active Tag</Text>
                      </View>
                    ) : (
                      <View style={[styles.noCheckpointBadge, { backgroundColor: colors.surface1 }]}>
                        <Text style={[styles.noCheckpointBadgeText, { color: colors.inkTertiary }]}>None Tagged</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.modeDesc, { color: colors.inkSecondary }]}>
                    {latestCalculatedTx
                      ? `Shows only transactions logged after tagged calculation (${new Date(
                          latestCalculatedTx.transactionDate
                        ).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })})`
                      : 'No transaction has been declared as calculated yet.'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* 3. By Month */}
              <TouchableOpacity
                style={[
                  styles.modeCard,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  selectedMode === 'month' && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                ]}
                onPress={() => setSelectedMode('month')}
                activeOpacity={0.7}
              >
                <View style={[styles.radioOuter, { borderColor: selectedMode === 'month' ? colors.brandPrimary : colors.inkTertiary }]}>
                  {selectedMode === 'month' && <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />}
                </View>
                <View style={styles.modeInfo}>
                  <Text
                    style={[
                      styles.modeTitle,
                      { color: selectedMode === 'month' ? colors.brandPrimary : colors.inkPrimary },
                    ]}
                  >
                    Select Month
                  </Text>
                  <Text style={[styles.modeDesc, { color: colors.inkSecondary }]}>View ledger activity restricted to one specific calendar month</Text>
                </View>
              </TouchableOpacity>

              {selectedMode === 'month' && (
                <View style={[styles.subConfigContainer, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                  <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>Choose Month:</Text>
                  <View style={styles.monthChipsGrid}>
                    {availableMonths.map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[
                          styles.monthChip,
                          { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                          selectedMonth === m && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                        ]}
                        onPress={() => setSelectedMonth(m)}
                      >
                        <Text
                          style={[
                            styles.monthChipText,
                            { color: colors.inkPrimary },
                            selectedMonth === m && styles.monthChipTextActive,
                          ]}
                        >
                          {formatMonthLabel(m)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* 4. Date Range */}
              <TouchableOpacity
                style={[
                  styles.modeCard,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  selectedMode === 'date_range' && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                ]}
                onPress={() => setSelectedMode('date_range')}
                activeOpacity={0.7}
              >
                <View style={[styles.radioOuter, { borderColor: selectedMode === 'date_range' ? colors.brandPrimary : colors.inkTertiary }]}>
                  {selectedMode === 'date_range' && <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />}
                </View>
                <View style={styles.modeInfo}>
                  <Text
                    style={[
                      styles.modeTitle,
                      { color: selectedMode === 'date_range' ? colors.brandPrimary : colors.inkPrimary },
                    ]}
                  >
                    Custom Date Range
                  </Text>
                  <Text style={[styles.modeDesc, { color: colors.inkSecondary }]}>Pick exact Start Date and End Date range</Text>
                </View>
              </TouchableOpacity>

              {selectedMode === 'date_range' && (
                <View style={[styles.subConfigContainer, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                  <View style={styles.rangePickersRow}>
                    <View style={styles.rangeCol}>
                      <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>From Date</Text>
                      <TouchableOpacity
                        style={[styles.datePickerBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
                        onPress={() => setShowStartCalendar(true)}
                      >
                        <Text style={[styles.datePickerBtnText, { color: colors.inkPrimary }]}>📅 {startDate}</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.rangeCol}>
                      <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>To Date</Text>
                      <TouchableOpacity
                        style={[styles.datePickerBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
                        onPress={() => setShowEndCalendar(true)}
                      >
                        <Text style={[styles.datePickerBtnText, { color: colors.inkPrimary }]}>📅 {endDate}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* Sort Order */}
            <View style={[styles.section, { marginTop: 14 }]}>
              <Text style={[styles.sectionLabel, { color: colors.inkTertiary }]}>SORT BY</Text>
              <View style={styles.sortGrid}>
                {([
                  { key: 'newest', label: '🕒 Newest First' },
                  { key: 'oldest', label: '📅 Oldest First' },
                  { key: 'highest', label: `📈 Highest ${getCurrencySymbol()}` },
                  { key: 'lowest', label: `📉 Lowest ${getCurrencySymbol()}` },
                ] as Array<{ key: TransactionSortBy; label: string }>).map((opt) => {
                  const active = selectedSort === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.sortChip,
                        {
                          backgroundColor: active ? colors.brandTint : colors.surface2,
                          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setSelectedSort(opt.key)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.sortChipText,
                          { color: active ? colors.brandPrimary : colors.inkSecondary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={[styles.footerRow, { borderTopColor: colors.borderSubtle }]}>
            <TouchableOpacity
              style={[
                styles.resetBtn,
                {
                  backgroundColor: colors.surface1,
                  borderColor: colors.borderSubtle,
                },
              ]}
              onPress={handleReset}
            >
              <Text style={[styles.resetBtnText, { color: colors.inkPrimary }]}>Clear / Reset</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.applyBtn,
                {
                  backgroundColor: colors.brandPrimary,
                  borderColor: colors.brandPrimary,
                },
              ]}
              onPress={handleApply}
            >
              <Text style={styles.applyBtnText}>Apply Filter</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Start Calendar Modal */}
      <Modal
        visible={showStartCalendar}
        transparent
        animationType="fade"
        onRequestClose={() => setShowStartCalendar(false)}
      >
        <View style={styles.calendarModalOverlay}>
          <CalendarPicker
            selectedDate={new Date(startDate)}
            onSelectDate={(date: Date) => {
              setStartDate(date.toISOString().split('T')[0] || '');
              setShowStartCalendar(false);
            }}
            onClose={() => setShowStartCalendar(false)}
          />
        </View>
      </Modal>

      {/* End Calendar Modal */}
      <Modal
        visible={showEndCalendar}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEndCalendar(false)}
      >
        <View style={styles.calendarModalOverlay}>
          <CalendarPicker
            selectedDate={new Date(endDate)}
            onSelectDate={(date: Date) => {
              setEndDate(date.toISOString().split('T')[0] || '');
              setShowEndCalendar(false);
            }}
            onClose={() => setShowEndCalendar(false)}
          />
        </View>
      </Modal>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 18,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.15)',
      },
    }),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 14,
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeBtnText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  body: {
    maxHeight: 400,
  },
  section: {
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  modeCardActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#F5F3FF',
  },
  modeCardDisabled: {
    opacity: 0.55,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginRight: 10,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4F46E5',
  },
  modeInfo: {
    flex: 1,
  },
  modeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  modeTitleActive: {
    color: '#4F46E5',
  },
  modeDesc: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeCheckpointBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  activeCheckpointBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#B45309',
  },
  noCheckpointBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  noCheckpointBadgeText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
  subConfigContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subConfigLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 8,
  },
  monthChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  monthChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  monthChipText: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
  },
  monthChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  rangePickersRow: {
    flexDirection: 'row',
    gap: 12,
  },
  rangeCol: {
    flex: 1,
  },
  datePickerBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  datePickerBtnText: {
    fontSize: 12,
    color: '#1E293B',
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  resetBtn: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  resetBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#64748B',
  },
  applyBtn: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F46E5',
  },
  applyBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sortGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sortChip: {
    width: '48%',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
