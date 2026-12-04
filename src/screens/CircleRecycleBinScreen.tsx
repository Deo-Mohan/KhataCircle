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
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupExpense, Group } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';

type RouteProps = RouteProp<RootStackParamList, 'CircleRecycleBin'>;

export const CircleRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { groupId } = route.params;
  const { app, colors, isDarkMode, themeMode } = useApp();

  const [group, setGroup] = useState<Group | null>(null);
  const [deletedExpenses, setDeletedExpenses] = useState<GroupExpense[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [grp, exps] = await Promise.all([
        app.groupRepo.getGroupById(groupId),
        app.expenseRepo.getDeletedExpensesByGroup(groupId),
      ]);
      setGroup(grp);
      setDeletedExpenses(exps);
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

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <View style={[styles.headerBar, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        <View>
          <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            {group?.title || 'Circle'} • Bin
          </Text>
          <HandDrawnUnderline width={110} height={6} color={colors.liabilityPrimary} style={{ marginTop: 2, marginBottom: 2 }} />
          <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
            {deletedExpenses.length} deleted {deletedExpenses.length === 1 ? 'expense' : 'expenses'}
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
      </View>

      <FlatList
        data={deletedExpenses}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyStateView
            icon="🗑️"
            title="Bin is Empty"
            description="Deleted Circle expenses will appear here for safe restoration or permanent removal."
          />
        }
        renderItem={({ item }) => {
          const dateStr = item.deletedAt
            ? new Date(item.deletedAt).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';

          return (
            <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
              <View style={styles.cardTop}>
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
                </View>
              </View>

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
            </View>
          );
        }}
      />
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
