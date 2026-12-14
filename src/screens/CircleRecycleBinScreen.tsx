/**
 * KhataCircle — Circle Recycle Bin Screen
 * Displays soft-deleted Circle expenses.
 * Restoring recalculates group balances and settlements immediately.
 * Permanent deletion completely cleans up participant rows.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupExpense, Group } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { isExpiredInBin, getRemainingBinDays, formatRemainingBinDays } from '../utils/binRetention';

type RouteProps = RouteProp<RootStackParamList, 'CircleRecycleBin'>;

export const CircleRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { groupId } = route.params;
  const { app, colors, isDarkMode, themeMode, hapticsEnabled } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [group, setGroup] = useState<Group | null>(null);
  const [deletedExpenses, setDeletedExpenses] = useState<GroupExpense[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isSelectionMode = selectedIds.length > 0;

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [grp, exps] = await Promise.all([
        app.groupRepo.getGroupById(groupId),
        app.expenseRepo.getDeletedExpensesByGroup(groupId),
      ]);
      const activeExps: GroupExpense[] = [];
      for (const exp of exps) {
        if (isExpiredInBin(exp.deletedAt)) {
          await app.expenseRepo.permanentDeleteExpense(exp.id);
        } else {
          activeExps.push(exp);
        }
      }
      setGroup(grp);
      setDeletedExpenses(activeExps);
    } catch (err) {
      console.warn('Failed to load circle recycle bin:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRestore = async (expenseId: string) => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.expenseRepo.restoreExpense(expenseId);
      await loadData();
      Alert.alert('Restored', 'Expense restored to active cycle. Circle balances and settlements recalculated.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to restore expense';
      Alert.alert('Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const executePermanentDelete = async (expenseId: string) => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.expenseRepo.permanentDeleteExpense(expenseId);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete expense';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePermanentDelete = (expenseId: string) => {
    const msg = 'This action cannot be undone. All participant records will be permanently removed.';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Permanently Delete Expense?\n\n${msg}`)) {
        void executePermanentDelete(expenseId);
      }
      return;
    }

    Alert.alert('Permanently Delete Expense?', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Permanently',
        style: 'destructive',
        onPress: () => void executePermanentDelete(expenseId),
      },
    ]);
  };

  const executeEmptyBin = async () => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.expenseRepo.emptyCircleRecycleBin(groupId);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to empty bin';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEmptyBin = () => {
    if (deletedExpenses.length === 0) return;
    const msg = `Permanently delete all ${deletedExpenses.length} items? This cannot be undone.`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Empty Circle Bin?\n\n${msg}`)) {
        void executeEmptyBin();
      }
      return;
    }

    Alert.alert('Empty Circle Bin?', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Empty All',
        style: 'destructive',
        onPress: () => void executeEmptyBin(),
      },
    ]);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleLongPress = (id: string) => {
    if (hapticsEnabled && Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleSelectAll = () => {
    if (selectedIds.length === deletedExpenses.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(deletedExpenses.map((e) => e.id));
    }
  };

  const handleBulkRestore = async () => {
    if (!app || selectedIds.length === 0) return;
    setIsProcessing(true);
    try {
      for (const id of selectedIds) {
        await app.expenseRepo.restoreExpense(id);
      }
      const count = selectedIds.length;
      setSelectedIds([]);
      await loadData();
      Alert.alert('Restored', `${count} ${count === 1 ? 'expense' : 'expenses'} restored to active cycle.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to restore selected expenses';
      Alert.alert('Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const executeBulkDelete = async () => {
    if (!app || selectedIds.length === 0) return;
    setIsProcessing(true);
    try {
      for (const id of selectedIds) {
        await app.expenseRepo.permanentDeleteExpense(id);
      }
      setSelectedIds([]);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete selected expenses';
      Alert.alert('Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const msg = `Permanently delete ${selectedIds.length} selected ${selectedIds.length === 1 ? 'expense' : 'expenses'}? This cannot be undone.`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Delete Selected?\n\n${msg}`)) {
        void executeBulkDelete();
      }
      return;
    }
    Alert.alert('Delete Selected?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Permanently', style: 'destructive', onPress: () => void executeBulkDelete() },
    ]);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <View style={[styles.headerBar, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        {isSelectionMode ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setSelectedIds([])}
                style={[styles.selectCloseBtn, { backgroundColor: colors.surface2 }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.inkPrimary }}>✕</Text>
              </TouchableOpacity>
              <Text style={[styles.title, { color: colors.inkPrimary }]}>
                {selectedIds.length} selected
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleSelectAll}
              style={[styles.selectAllBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.selectAllText, { color: colors.brandPrimary }]}>
                {selectedIds.length === deletedExpenses.length ? 'Deselect All' : 'Select All'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View>
              <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
                {group?.title || 'Circle'} • Bin
              </Text>
              <HandDrawnUnderline width={110} height={6} color={colors.liabilityPrimary} style={{ marginTop: 2, marginBottom: 2 }} />
              <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
                {deletedExpenses.length} deleted {deletedExpenses.length === 1 ? 'expense' : 'expenses'} • Hold to select
              </Text>
            </View>
            {deletedExpenses.length > 0 && (
              <TouchableOpacity
                style={[
                  styles.emptyBtn,
                  { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
                ]}
                onPress={handleEmptyBin}
                disabled={isProcessing}
                activeOpacity={0.8}
              >
                <Text style={[styles.emptyBtnText, { color: colors.liabilityPrimary }]}>Empty Bin</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      <FlatList
        data={deletedExpenses}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, isSelectionMode && { paddingBottom: bottomInset + 84 }]}
        ListEmptyComponent={
          <EmptyStateView
            icon="🗑️"
            title="Bin is Empty"
            description="Deleted Circle expenses will appear here for safe restoration or permanent removal."
          />
        }
        renderItem={({ item }) => {
          const isSelected = selectedIds.includes(item.id);
          const dateStr = item.deletedAt
            ? new Date(item.deletedAt).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';

          return (
            <TouchableOpacity
              activeOpacity={0.85}
              onLongPress={() => handleLongPress(item.id)}
              onPress={() => {
                if (isSelectionMode) toggleSelect(item.id);
              }}
              style={[
                styles.card,
                {
                  backgroundColor: isSelected ? colors.brandTint : colors.surface1,
                  borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}
            >
              <View style={styles.cardTop}>
                {isSelectionMode && (
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: isSelected ? colors.brandPrimary : colors.borderBold,
                        backgroundColor: isSelected ? colors.brandPrimary : 'transparent',
                        marginRight: 10,
                        marginTop: 2,
                      },
                    ]}
                  >
                    {isSelected ? <Text style={styles.checkboxTick}>✓</Text> : null}
                  </View>
                )}
                <View style={{ flex: 1, alignItems: 'flex-start', marginRight: 8 }}>
                  {(() => {
                    const meta = extractTransactionMetaFromNote(item.description);
                    return (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {meta.paymentApp ? <PaymentAppIcon id={meta.paymentApp} size={15} /> : null}
                        <Text style={[styles.expTitle, { color: colors.inkPrimary }]}>{meta.cleanText || item.description}</Text>
                      </View>
                    );
                  })()}
                  <View
                    style={{
                      backgroundColor: colors.surface2,
                      borderColor: colors.borderSubtle,
                      borderWidth: 1,
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      marginTop: 4,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: colors.inkSecondary }}>
                      {item.category || 'Other'}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amount, { color: colors.inkPrimary }]}>{formatCurrency(item.totalAmount)}</Text>
                  <Text style={[styles.deletedDate, { color: colors.inkTertiary }]}>
                    Deleted {dateStr || 'recently'}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '700',
                      marginTop: 2,
                      color:
                        getRemainingBinDays(item.deletedAt) <= 5
                          ? colors.liabilityPrimary
                          : colors.inkTertiary,
                    }}
                  >
                    ⏳ {formatRemainingBinDays(item.deletedAt)}
                  </Text>
                </View>
              </View>

              {!isSelectionMode && (
                <View style={[styles.cardActions, { borderTopColor: colors.borderSubtle }]}>
                  <TouchableOpacity
                    style={[styles.btn, styles.restoreBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
                    onPress={() => handleRestore(item.id)}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.restoreBtnText, { color: colors.brandPrimary }]}>Restore</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btn, styles.permDeleteBtn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
                    onPress={() => handlePermanentDelete(item.id)}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.permDeleteBtnText, { color: colors.liabilityPrimary }]}>Delete Permanently</Text>
                  </TouchableOpacity>
                </View>
              )}
            </TouchableOpacity>
          );
        }}
      />

      {isSelectionMode && (
        <View
          style={[
            styles.bulkBar,
            {
              backgroundColor: colors.surface1,
              borderTopColor: colors.borderSubtle,
              paddingBottom: bottomInset,
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.bulkBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
            onPress={handleBulkRestore}
            disabled={isProcessing}
            activeOpacity={0.8}
          >
            <Text style={[styles.bulkBtnText, { color: colors.brandPrimary }]}>
              Restore ({selectedIds.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.bulkBtn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
            onPress={handleBulkDelete}
            disabled={isProcessing}
            activeOpacity={0.8}
          >
            <Text style={[styles.bulkBtnText, { color: colors.liabilityPrimary }]}>
              Delete ({selectedIds.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  subTitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  emptyBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1.5,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 12,
    ...theme.brutal.shadowSm,
  },
  emptyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  selectCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  selectAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxTick: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  bulkBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  bulkBtn: {
    flex: 1,
    paddingVertical: 12,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  expTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  categoryBadge: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  amount: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  deletedDate: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  btn: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    ...theme.brutal.shadowSm,
  },
  restoreBtn: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
  },
  restoreBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  permDeleteBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECDD3',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
  },
  permDeleteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },
});
