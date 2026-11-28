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
  ActivityIndicator,
  Alert,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupExpense, Group } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'CircleRecycleBin'>;

export const CircleRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { groupId } = route.params;
  const { app } = useApp();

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

  const handlePermanentDelete = (expenseId: string) => {
    Alert.alert(
      'Permanently Delete Expense?',
      'This action cannot be undone. All participant records will be permanently removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            if (!app) return;
            setIsProcessing(true);
            try {
              await app.expenseRepo.permanentDeleteExpense(expenseId);
              await loadData();
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Failed to delete expense';
              Alert.alert('Error', msg);
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  const handleEmptyBin = () => {
    if (deletedExpenses.length === 0) return;
    Alert.alert(
      'Empty Circle Recycle Bin?',
      `Permanently delete all ${deletedExpenses.length} items? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty All',
          style: 'destructive',
          onPress: async () => {
            if (!app) return;
            setIsProcessing(true);
            try {
              await app.expenseRepo.emptyCircleRecycleBin(groupId);
              await loadData();
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Failed to empty bin';
              Alert.alert('Error', msg);
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerBar}>
        <View>
          <Text style={styles.title}>{group?.title || 'Circle'} • Recycle Bin</Text>
          <Text style={styles.subTitle}>
            {deletedExpenses.length} deleted {deletedExpenses.length === 1 ? 'expense' : 'expenses'}
          </Text>
        </View>
        {deletedExpenses.length > 0 && (
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={handleEmptyBin}
            disabled={isProcessing}
          >
            <Text style={styles.emptyBtnText}>Empty Bin</Text>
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
            title="Recycle Bin is Empty"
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
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expTitle}>{item.description}</Text>
                  <Text style={styles.categoryBadge}>{item.category || 'Other'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.amount}>{formatCurrency(item.totalAmount)}</Text>
                  <Text style={styles.deletedDate}>Deleted {dateStr || 'recently'}</Text>
                </View>
              </View>

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={[styles.btn, styles.restoreBtn]}
                  onPress={() => handleRestore(item.id)}
                  disabled={isProcessing}
                >
                  <Text style={styles.restoreBtnText}>Restore</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.permDeleteBtn]}
                  onPress={() => handlePermanentDelete(item.id)}
                  disabled={isProcessing}
                >
                  <Text style={styles.permDeleteBtnText}>Delete Permanently</Text>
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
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
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restoreBtn: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  restoreBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  permDeleteBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  permDeleteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },
});
