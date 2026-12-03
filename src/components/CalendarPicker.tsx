/**
 * KhataCircle — Enhanced Smartphone Calendar Picker
 * Clean, tactile, thumb-friendly monthly calendar grid optimized for mobile screens.
 * Features:
 * 1. Prominent Month / Year header with large touch-friendly navigation buttons.
 * 2. High-contrast 7-day weekday headers with weekend distinction.
 * 3. 42px touch-target date cells with crisp selected and today indicator states.
 * 4. Deduplicated header without redundant presets when parent provides them.
 * 5. Selected date confirmation bar with quick 'Done' dismiss action.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useApp } from '../context/AppContext';

interface CalendarPickerProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  title?: string;
  showPresets?: boolean;
  onClose?: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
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

export const CalendarPicker: React.FC<CalendarPickerProps> = ({
  selectedDate,
  onSelectDate,
  title = 'CALENDAR',
  showPresets = false,
  onClose,
}) => {
  const { colors } = useApp();
  const [viewYear, setViewYear] = useState(selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedDate.getMonth()); // 0-11

  // Synchronize view when selectedDate changes from outside
  useEffect(() => {
    setViewYear(selectedDate.getFullYear());
    setViewMonth(selectedDate.getMonth());
  }, [selectedDate]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Calculate days in the view month
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sunday

  const today = new Date();
  const isSelectedSameMonth =
    selectedDate.getFullYear() === viewYear && selectedDate.getMonth() === viewMonth;

  // Build grid cells (empty leading slots + 1..daysInMonth)
  const cells: Array<{ day: number | null; isSelected: boolean; isToday: boolean }> = [];
  for (let i = 0; i < firstDayIndex; i++) {
    cells.push({ day: null, isSelected: false, isToday: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const isSel = isSelectedSameMonth && selectedDate.getDate() === d;
    const isTod =
      today.getFullYear() === viewYear &&
      today.getMonth() === viewMonth &&
      today.getDate() === d;
    cells.push({ day: d, isSelected: isSel, isToday: isTod });
  }

  const handleSelectDay = (day: number) => {
    // Preserve existing time hours/minutes
    const updated = new Date(
      viewYear,
      viewMonth,
      day,
      selectedDate.getHours(),
      selectedDate.getMinutes()
    );
    onSelectDate(updated);
  };

  const handleSelectToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(now);
  };

  const handleSelectYesterday = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    setViewYear(y.getFullYear());
    setViewMonth(y.getMonth());
    onSelectDate(y);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
      {/* Optional Preset Chips row (rendered only if explicitly requested) */}
      {showPresets && (
        <View style={[styles.presetsRow, { borderBottomColor: colors.borderSubtle }]}>
          <Text style={[styles.titleText, { color: colors.inkTertiary }]}>{title}</Text>
          <View style={styles.quickChips}>
            <TouchableOpacity
              style={[
                styles.presetChip,
                { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                today.toDateString() === selectedDate.toDateString() && {
                  backgroundColor: colors.brandTint,
                  borderColor: colors.brandPrimary,
                },
              ]}
              onPress={handleSelectToday}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.presetChipText,
                  { color: colors.inkSecondary },
                  today.toDateString() === selectedDate.toDateString() && { color: colors.brandPrimary },
                ]}
              >
                Today
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.presetChip,
                { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                (() => {
                  const y = new Date();
                  y.setDate(y.getDate() - 1);
                  return y.toDateString() === selectedDate.toDateString();
                })() && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
              ]}
              onPress={handleSelectYesterday}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.presetChipText,
                  { color: colors.inkSecondary },
                  (() => {
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    return y.toDateString() === selectedDate.toDateString();
                  })() && { color: colors.brandPrimary },
                ]}
              >
                Yesterday
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Month & Year Navigation Header with tactile thumb controls */}
      <View style={[styles.monthNavRow, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
        <TouchableOpacity
          style={[styles.navArrowBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
          onPress={handlePrevMonth}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.navArrowText, { color: colors.inkPrimary }]}>‹</Text>
        </TouchableOpacity>

        <View style={styles.monthYearCenter}>
          <Text style={[styles.monthYearText, { color: colors.inkPrimary }]}>
            {MONTH_NAMES[viewMonth]} <Text style={[styles.yearText, { color: colors.inkSecondary }]}>{viewYear}</Text>
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.navArrowBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
          onPress={handleNextMonth}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.navArrowText, { color: colors.inkPrimary }]}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Weekday Labels (Su, Mo, Tu, ...) */}
      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((wd, i) => (
          <View key={`weekday_${wd}_${i}`} style={styles.weekdayCol}>
            <Text
              style={[
                styles.weekdayText,
                { color: colors.inkTertiary },
                (i === 0 || i === 6) && styles.weekendText,
              ]}
            >
              {wd}
            </Text>
          </View>
        ))}
      </View>

      {/* Days Grid with large thumb targets */}
      <View style={styles.grid}>
        {cells.map((cell, idx) => {
          const cellKey = `cal_${viewYear}_${viewMonth}_${idx}_${cell.day ?? 'empty'}`;
          if (cell.day === null) {
            return <View key={cellKey} style={styles.dayCellContainer} />;
          }

          return (
            <View key={cellKey} style={styles.dayCellContainer}>
              <TouchableOpacity
                style={[
                  styles.dayButton,
                  cell.isSelected && { backgroundColor: colors.brandPrimary, shadowColor: colors.brandPrimary },
                  cell.isToday &&
                    !cell.isSelected && {
                      backgroundColor: colors.brandTint,
                      borderWidth: 1.5,
                      borderColor: colors.brandPrimary,
                    },
                ]}
                onPress={() => handleSelectDay(cell.day!)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.dayText,
                    { color: colors.inkPrimary },
                    cell.isSelected && styles.dayTextSelected,
                    cell.isToday && !cell.isSelected && { color: colors.brandPrimary, fontWeight: '800' },
                  ]}
                >
                  {cell.day}
                </Text>
                {cell.isToday && !cell.isSelected && (
                  <View style={[styles.todayIndicatorDot, { backgroundColor: colors.brandPrimary }]} />
                )}
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      {/* Selected Date Summary & Done Footer */}
      <View style={[styles.selectedFooter, { borderTopColor: colors.borderSubtle }]}>
        <View style={styles.selectedDateBadge}>
          <Text style={[styles.selectedDateLabel, { color: colors.inkTertiary }]}>Date:</Text>
          <Text style={[styles.selectedDateValue, { color: colors.inkPrimary }]}>
            {selectedDate.toLocaleDateString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </Text>
        </View>

        {onClose && (
          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={[styles.doneBtnText, { color: colors.brandPrimary }]}>Done ✓</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  titleText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  quickChips: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  navArrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  navArrowText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1E293B',
    lineHeight: 24,
    marginTop: -2,
  },
  monthYearCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthYearText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  yearText: {
    color: '#64748B',
    fontWeight: '600',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  weekdayCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  weekendText: {
    color: '#EF4444',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellContainer: {
    width: '14.28%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 1,
  },
  dayButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dayButtonSelected: {
    backgroundColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  dayButtonToday: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#93C5FD',
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  dayTextToday: {
    color: '#1D4ED8',
    fontWeight: '800',
  },
  todayIndicatorDot: {
    position: 'absolute',
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2563EB',
  },
  selectedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  selectedDateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectedDateLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  selectedDateValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  doneBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  doneBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
});

