/**
 * KhataCircle — Customer Recycle Bin Screen
 * Displays soft-deleted customer transactions.
 * Supports restoring records (which recalculates customer balance immediately)
 * and permanent deletion with confirmation.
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
import { PersonalTransaction, Customer } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'CustomerRecycleBin'>;

export const CustomerRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { customerId } = route.params;
  const { app } = useApp();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [deletedTxs, setDeletedTxs] = useState<PersonalTransaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [cust, txs] = await Promise.all([
        app.customerRepo.getCustomerById(customerId),
        app.transactionRepo.getDeletedTransactionsByCustomer(customerId),
      ]);
      setCustomer(cust);
      setDeletedTxs(txs);
    } catch (err) {
      console.warn('Failed to load recycle bin:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, customerId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRestore = async (txId: string) => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.transactionRepo.restoreTransaction(txId);
      await loadData();
      Alert.alert('Restored', 'Transaction has been restored to the customer ledger.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to restore transaction';
      Alert.alert('Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePermanentDelete = (txId: string) => {
    Alert.alert(
      'Permanently Delete Transaction?',
      'This action cannot be undone. The transaction will be completely erased from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            if (!app) return;
            setIsProcessing(true);
            try {
              await app.transactionRepo.deleteTransaction(txId);
              await loadData();
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Failed to delete transaction';
              Alert.alert('Error', msg);
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  const handleEmptyRecycleBin = () => {
    if (deletedTxs.length === 0) return;
    Alert.alert(
      'Empty Recycle Bin?',
      `Permanently delete all ${deletedTxs.length} items in this recycle bin? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty All',
          style: 'destructive',
          onPress: async () => {
            if (!app) return;
            setIsProcessing(true);
            try {
              await app.transactionRepo.emptyCustomerRecycleBin(customerId);
              await loadData();
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Failed to empty recycle bin';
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
          <Text style={styles.title}>{customer?.name || 'Customer'} • Bin</Text>
          <Text style={styles.subTitle}>
            {deletedTxs.length} deleted {deletedTxs.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
        {deletedTxs.length > 0 && (
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={handleEmptyRecycleBin}
            disabled={isProcessing}
          >
            <Text style={styles.emptyBtnText}>Empty Bin</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={deletedTxs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyStateView
            icon="🗑️"
            title="Recycle Bin is Empty"
            description="Deleted customer transactions will appear here for safe restoration or permanent removal."
          />
        }
        renderItem={({ item }) => {
          const isGave = item.type === 'gave';
          const badgeColor = isGave ? '#EF4444' : '#10B981';
          const typeLabel = isGave ? 'You Gave' : 'You Received';
          const deletedDateStr = item.deletedAt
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
                <View>
                  <Text style={[styles.typeBadge, { color: badgeColor }]}>{typeLabel}</Text>
                  <Text style={styles.amount}>{formatCurrency(item.amount)}</Text>
                </View>
                <View style={styles.dateCol}>
                  <Text style={styles.metaLabel}>Deleted on</Text>
                  <Text style={styles.dateText}>{deletedDateStr || 'Recently'}</Text>
                </View>
              </View>

              {item.note ? <Text style={styles.noteText}>"{item.note}"</Text> : null}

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
    marginBottom: 8,
  },
  typeBadge: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  dateCol: {
    alignItems: 'flex-end',
  },
  metaLabel: {
    fontSize: 11,
    color: '#94A3B8',
  },
  dateText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  noteText: {
    fontSize: 13,
    color: '#475569',
    fontStyle: 'italic',
    marginBottom: 12,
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
