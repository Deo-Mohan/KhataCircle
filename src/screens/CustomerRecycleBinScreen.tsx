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
  Alert,
  Platform,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PersonalTransaction, Customer } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';

type RouteProps = RouteProp<RootStackParamList, 'CustomerRecycleBin'>;

export const CustomerRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { customerId } = route.params;
  const { app, colors, isDarkMode, themeMode } = useApp();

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

  const executePermanentDelete = async (txId: string) => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.transactionRepo.deleteTransaction(txId);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete transaction';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePermanentDelete = (txId: string) => {
    const msg = 'This action cannot be undone. The transaction will be completely erased from this device.';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Permanently Delete Transaction?\n\n${msg}`)) {
        void executePermanentDelete(txId);
      }
      return;
    }

    Alert.alert('Permanently Delete Transaction?', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Permanently',
        style: 'destructive',
        onPress: () => void executePermanentDelete(txId),
      },
    ]);
  };

  const executeEmptyRecycleBin = async () => {
    if (!app) return;
    setIsProcessing(true);
    try {
      await app.transactionRepo.emptyCustomerRecycleBin(customerId);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to empty recycle bin';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEmptyRecycleBin = () => {
    if (deletedTxs.length === 0) return;
    const msg = `Permanently delete all ${deletedTxs.length} items in this recycle bin? This cannot be undone.`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Empty Recycle Bin?\n\n${msg}`)) {
        void executeEmptyRecycleBin();
      }
      return;
    }

    Alert.alert('Empty Recycle Bin?', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Empty All',
        style: 'destructive',
        onPress: () => void executeEmptyRecycleBin(),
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
            {customer?.name || 'Customer'} • Bin
          </Text>
          <HandDrawnUnderline width={110} height={6} color={colors.liabilityPrimary} style={{ marginTop: 2, marginBottom: 2 }} />
          <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
            {deletedTxs.length} deleted {deletedTxs.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
        {deletedTxs.length > 0 && (
          <TouchableOpacity
            style={[
              styles.emptyBtn,
              { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
            ]}
            onPress={handleEmptyRecycleBin}
            disabled={isProcessing}
            activeOpacity={0.8}
          >
            <Text style={[styles.emptyBtnText, { color: colors.liabilityPrimary }]}>Empty Bin</Text>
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
            <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={[styles.typeBadge, { color: badgeColor }]}>{typeLabel}</Text>
                  <Text style={[styles.amount, { color: colors.inkPrimary }]}>{formatCurrency(item.amount)}</Text>
                </View>
                <View style={styles.dateCol}>
                  <Text style={[styles.metaLabel, { color: colors.inkTertiary }]}>Deleted on</Text>
                  <Text style={[styles.dateText, { color: colors.inkSecondary }]}>{deletedDateStr || 'Recently'}</Text>
                </View>
              </View>

              {(() => {
                const meta = extractTransactionMetaFromNote(item.note);
                if (!meta.paymentApp && !meta.cleanText) return null;
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    {meta.paymentApp ? <PaymentAppIcon id={meta.paymentApp} size={15} /> : null}
                    {meta.cleanText ? (
                      <Text style={[styles.noteText, { color: colors.inkSecondary, marginTop: 0 }]}>"{meta.cleanText}"</Text>
                    ) : null}
                  </View>
                );
              })()}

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
