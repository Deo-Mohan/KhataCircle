/**
 * KhataCircle — Edit History Comparison Table
 * Renders audit modifications in a 2-column table comparing:
 * - NOW (Current Data)
 * - PREV (Previous Data)
 * Filtering to show ONLY edited fields per edit version.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TransactionType } from '../types/index';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/money';
import { PaymentAppIcon, extractTransactionMetaFromNote } from './PaymentAppSelector';

export interface GenericEditItem {
  id?: string;
  previousAmount?: number;
  previousType?: TransactionType;
  previousDate?: string;
  previousNote?: string;
  billsDeleted?: boolean;
  editedAt: string;
}

export interface GenericCurrentItem {
  amount: number;
  type?: TransactionType;
  transactionDate?: string;
  expenseDate?: string;
  note?: string;
  description?: string;
}

interface EditHistoryTableProps {
  edits: GenericEditItem[];
  currentTx: GenericCurrentItem;
}

export const EditHistoryTable: React.FC<EditHistoryTableProps> = ({ edits, currentTx }) => {
  const { colors, isDarkMode } = useApp();

  const nowTextColor = isDarkMode ? colors.assetPrimary : colors.assetDark;
  const prevTextColor = isDarkMode ? colors.liabilityPrimary : colors.liabilityDark;

  if (!edits || edits.length === 0) {
    return (
      <View style={[styles.emptyBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.emptyText, { color: colors.inkTertiary }]}>No previous edits recorded for this entry.</Text>
      </View>
    );
  }

  const sortedEdits = [...edits].sort(
    (a, b) => new Date(b.editedAt).getTime() - new Date(a.editedAt).getTime()
  );

  const formatEditHeader = (editedAtStr: string, editNumber: number) => {
    try {
      const d = new Date(editedAtStr);
      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = monthNames[d.getMonth()];

      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'pm' : 'am';
      hours = hours % 12;
      hours = hours ? hours : 12;

      return `Edit ${editNumber} at ${hours}:${minutes} ${ampm} ${day} ${month}`;
    } catch {
      return `Edit ${editNumber}`;
    }
  };

  const formatDateDisplay = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = monthNames[d.getMonth()];
      const year = d.getFullYear();

      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'pm' : 'am';
      hours = hours % 12;
      hours = hours ? hours : 12;

      if (d.getHours() !== 0 || d.getMinutes() !== 0) {
        return `${day} ${month} ${year} • ${hours}:${minutes} ${ampm}`;
      }
      return `${day} ${month} ${year}`;
    } catch {
      return dateStr;
    }
  };

  const currAmount = currentTx.amount;
  const currDate = currentTx.transactionDate || currentTx.expenseDate || '';
  const currNote = (currentTx.note !== undefined ? currentTx.note : currentTx.description) || '';

  return (
    <View style={styles.container}>
      {sortedEdits.map((edit, idx) => {
        const editNumber = sortedEdits.length - idx;
        const newerEdit = idx > 0 ? sortedEdits[idx - 1] : null;
        const afterAmount =
          newerEdit && newerEdit.previousAmount !== undefined ? newerEdit.previousAmount : currAmount;
        const afterType = newerEdit?.previousType || currentTx.type;
        const afterDate = newerEdit?.previousDate || currDate;
        const afterNote =
          newerEdit && newerEdit.previousNote !== undefined ? newerEdit.previousNote : currNote;

        // Compute which fields were actually edited in THIS snapshot
        const amountChanged =
          edit.previousAmount !== undefined &&
          (edit.previousAmount !== afterAmount || (edit.previousType && afterType && edit.previousType !== afterType));

        const dateChanged =
          Boolean(edit.previousDate) &&
          new Date(edit.previousDate!).getTime() !== new Date(afterDate).getTime();

        const noteChanged =
          edit.previousNote !== undefined &&
          (edit.previousNote || '').trim() !== afterNote.trim();

        const billDeleted = Boolean(edit.billsDeleted);

        // If none differ, fallback to amount or bill status
        const showAmount = amountChanged || (!dateChanged && !noteChanged && !billDeleted);
        const showDate = dateChanged;
        const showNote = noteChanged;
        const showBill = billDeleted;

        return (
          <View
            key={edit.id ? `edit_${edit.id}` : `edit_idx_${idx}`}
            style={[styles.editSection, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, shadowColor: colors.borderBold }]}
          >
            {/* Header: e.g. Edit 1 at 10:00 am 27 Nov */}
            <View style={[styles.sectionHeaderRow, { backgroundColor: colors.surface2, borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.sectionTitleText, { color: colors.inkPrimary }]}>{formatEditHeader(edit.editedAt, editNumber)}</Text>
              <Text
                style={[
                  styles.versionBadge,
                  {
                    color: isDarkMode ? colors.accentYellow : '#D97706',
                    backgroundColor: isDarkMode ? colors.accentYellowBg : '#FEF3C7',
                  },
                ]}
              >
                Snapshot #{editNumber}
              </Text>
            </View>

            {/* 2-Column Comparison Table */}
            <View style={[styles.table, { backgroundColor: colors.surface1 }]}>
              {/* Table Header */}
              <View style={[styles.tableHeaderRow, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface2 }]}>
                <View style={[styles.fieldColHeader, { borderRightColor: colors.borderSubtle }]}>
                  <Text style={[styles.headerLabelText, { color: colors.inkTertiary }]}>FIELD</Text>
                </View>
                <View style={[styles.nowColHeader, { backgroundColor: colors.assetBg, borderRightColor: colors.borderSubtle }]}>
                  <Text style={[styles.headerNowText, { color: nowTextColor }]}>NOW (Current)</Text>
                </View>
                <View style={[styles.prevColHeader, { backgroundColor: colors.liabilityBg }]}>
                  <Text style={[styles.headerPrevText, { color: prevTextColor }]}>PREV (Previous)</Text>
                </View>
              </View>

              {/* Rows: ONLY SHOW EDITED DATA */}
              {showAmount && (
                <View style={[styles.tableRow, { borderBottomColor: colors.borderSubtle }]}>
                  <View style={[styles.fieldCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface2 }]}>
                    <Text style={[styles.fieldNameText, { color: colors.inkSecondary }]}>Amount</Text>
                  </View>
                  <View style={[styles.nowCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.nowValueText, { color: nowTextColor }]}>
                      {formatCurrency(afterAmount)}
                    </Text>
                    {afterType ? (
                      <Text style={[styles.subTypeText, { color: colors.inkTertiary }]}>{afterType.toUpperCase()}</Text>
                    ) : null}
                  </View>
                  <View style={[styles.prevCol, { backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.prevValueText, { color: prevTextColor }]}>
                      {formatCurrency(edit.previousAmount ?? 0)}
                    </Text>
                    {edit.previousType ? (
                      <Text style={[styles.subTypeText, { color: colors.inkTertiary }]}>{edit.previousType.toUpperCase()}</Text>
                    ) : null}
                  </View>
                </View>
              )}

              {showDate && (
                <View style={[styles.tableRow, { borderBottomColor: colors.borderSubtle }]}>
                  <View style={[styles.fieldCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface2 }]}>
                    <Text style={[styles.fieldNameText, { color: colors.inkSecondary }]}>Date</Text>
                  </View>
                  <View style={[styles.nowCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.nowValueText, { color: nowTextColor }]}>
                      {formatDateDisplay(afterDate)}
                    </Text>
                  </View>
                  <View style={[styles.prevCol, { backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.prevValueText, { color: prevTextColor }]}>
                      {formatDateDisplay(edit.previousDate || '')}
                    </Text>
                  </View>
                </View>
              )}

              {showNote && (() => {
                const currMeta = extractTransactionMetaFromNote(afterNote);
                const prevMeta = extractTransactionMetaFromNote(edit.previousNote || '');
                return (
                  <View style={[styles.tableRow, { borderBottomColor: colors.borderSubtle }]}>
                    <View style={[styles.fieldCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface2 }]}>
                      <Text style={[styles.fieldNameText, { color: colors.inkSecondary }]}>Note</Text>
                    </View>
                    <View style={[styles.nowCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface1 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        {currMeta.paymentApp ? (
                          <PaymentAppIcon id={currMeta.paymentApp} size={15} />
                        ) : null}
                        <Text style={[styles.nowValueText, { flex: 1, color: nowTextColor }]} numberOfLines={2}>
                          {currMeta.cleanText || '(None)'}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.prevCol, { backgroundColor: colors.surface1 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        {prevMeta.paymentApp ? (
                          <PaymentAppIcon id={prevMeta.paymentApp} size={15} />
                        ) : null}
                        <Text style={[styles.prevValueText, { flex: 1, color: prevTextColor }]} numberOfLines={2}>
                          {prevMeta.cleanText || '(None)'}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })()}

              {showBill && (
                <View style={[styles.tableRow, styles.lastRow, { borderBottomColor: colors.borderSubtle }]}>
                  <View style={[styles.fieldCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface2 }]}>
                    <Text style={[styles.fieldNameText, { color: colors.inkSecondary }]}>Bill / Receipt</Text>
                  </View>
                  <View style={[styles.nowCol, { borderRightColor: colors.borderSubtle, backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.nowValueText, { color: nowTextColor }]}>No receipt</Text>
                    <Text style={[styles.subTypeText, { color: colors.inkTertiary }]}>REMOVED</Text>
                  </View>
                  <View style={[styles.prevCol, { backgroundColor: colors.surface1 }]}>
                    <Text style={[styles.prevValueText, { color: prevTextColor, fontWeight: '700' }]}>
                      Bill deleted 🗑️
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  emptyBox: {
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  editSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  sectionTitleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  versionBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#D97706',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  table: {
    backgroundColor: '#FFFFFF',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  fieldColHeader: {
    width: '24%',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  headerLabelText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  nowColHeader: {
    width: '38%',
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: '#F0FDF4',
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  headerNowText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 0.3,
  },
  prevColHeader: {
    width: '38%',
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: '#FEF2F2',
  },
  headerPrevText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B91C1C',
    letterSpacing: 0.3,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  fieldCol: {
    width: '24%',
    paddingVertical: 8,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
    backgroundColor: '#FAFAFA',
  },
  fieldNameText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  nowCol: {
    width: '38%',
    paddingVertical: 8,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  nowValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  prevCol: {
    width: '38%',
    paddingVertical: 8,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  prevValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  subTypeText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
});
