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
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PersonalTransaction, Customer } from '../types/index';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { theme } from '../utils/theme';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { isExpiredInBin, getRemainingBinDays, formatRemainingBinDays } from '../utils/binRetention';

type RouteProps = RouteProp<RootStackParamList, 'CustomerRecycleBin'>;

export const CustomerRecycleBinScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { customerId } = route.params;
  const { app, colors, isDarkMode, themeMode, hapticsEnabled } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [deletedTxs, setDeletedTxs] = useState<PersonalTransaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isSelectionMode = selectedIds.length > 0;

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [cust, txs] = await Promise.all([
        app.customerRepo.getCustomerById(customerId),
        app.transactionRepo.getDeletedTransactionsByCustomer(customerId),
      ]);
      const activeTxs: PersonalTransaction[] = [];
      for (const tx of txs) {
        if (isExpiredInBin(tx.deletedAt)) {
          await app.transactionRepo.deleteTransaction(tx.id);
        } else {
          activeTxs.push(tx);
        }
      }
      setCustomer(cust);
      setDeletedTxs(activeTxs);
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
    if (selectedIds.length === deletedTxs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(deletedTxs.map((t) => t.id));
    }
  };

  const handleBulkRestore = async () => {
    if (!app || selectedIds.length === 0) return;
    setIsProcessing(true);
    try {
      for (const id of selectedIds) {
        await app.transactionRepo.restoreTransaction(id);
      }
      const count = selectedIds.length;
      setSelectedIds([]);
      await loadData();
      Alert.alert('Restored', `${count} ${count === 1 ? 'transaction' : 'transactions'} restored to the ledger.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to restore selected transactions';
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
        await app.transactionRepo.deleteTransaction(id);
      }
      setSelectedIds([]);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete selected transactions';
      Alert.alert('Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const msg = `Permanently delete ${selectedIds.length} selected ${selectedIds.length === 1 ? 'item' : 'items'}? This cannot be undone.`;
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
                {selectedIds.length === deletedTxs.length ? 'Deselect All' : 'Select All'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View>
              <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
                {customer?.name || 'Customer'} • Bin
              </Text>
              <HandDrawnUnderline width={110} height={6} color={colors.liabilityPrimary} style={{ marginTop: 2, marginBottom: 2 }} />
              <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
                {deletedTxs.length} deleted {deletedTxs.length === 1 ? 'item' : 'items'} • Hold to select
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
          </>
        )}
      </View>

      <FlatList
        data={deletedTxs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, isSelectionMode && { paddingBottom: bottomInset + 84 }]}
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
          const isSelected = selectedIds.includes(item.id);
          const deletedDateStr = item.deletedAt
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {isSelectionMode && (
                    <View
                      style={[
                        styles.checkbox,
                        {
                          borderColor: isSelected ? colors.brandPrimary : colors.borderBold,
                          backgroundColor: isSelected ? colors.brandPrimary : 'transparent',
                        },
                      ]}
                    >
                      {isSelected ? <Text style={styles.checkboxTick}>✓</Text> : null}
                    </View>
                  )}
                  <View>
                    <Text style={[styles.typeBadge, { color: badgeColor }]}>{typeLabel}</Text>
                    <Text style={[styles.amount, { color: colors.inkPrimary }]}>{formatCurrency(item.amount)}</Text>
                  </View>
                </View>
                <View style={styles.dateCol}>
                  <Text style={[styles.metaLabel, { color: colors.inkTertiary }]}>Deleted on</Text>
                  <Text style={[styles.dateText, { color: colors.inkSecondary }]}>{deletedDateStr || 'Recently'}</Text>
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
