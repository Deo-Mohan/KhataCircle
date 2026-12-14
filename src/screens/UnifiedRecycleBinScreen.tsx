/**
 * KhataCircle — Unified Recycle Bin Screen
 * Displays all soft-deleted transactions across both Individual Customers and Group Circles.
 * Supports filtering (Source: All / Individual / Groups, Month, Entry Type),
 * sorting (Newest/Oldest Deleted, Highest/Lowest Amount, Entry Date),
 * search, and touch-and-hold multi-select (Select All, Bulk Restore, Bulk Permanent Delete).
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/money';
import { EmptyStateView } from '../components/EmptyStateView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';
import { isExpiredInBin, getRemainingBinDays, formatRemainingBinDays } from '../utils/binRetention';
import { theme } from '../utils/theme';

type BinSourceFilter = 'all' | 'individual' | 'group';
type BinTypeFilter = 'all' | 'gave' | 'got' | 'expense';
type BinSortOption = 'deleted_desc' | 'deleted_asc' | 'amount_desc' | 'amount_asc' | 'entry_desc';

interface UnifiedBinItem {
  uid: string; // e.g. 'tx_<id>' or 'exp_<id>'
  rawId: string;
  source: 'individual' | 'group';
  entityName: string; // Customer name or Circle title
  entitySub?: string; // 'You Gave' / 'You Received' / category
  txType?: 'gave' | 'got';
  amount: number;
  rawNote: string;
  entryDate: string;
  deletedAt: string;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getMonthKey(dateStr?: string): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export const UnifiedRecycleBinScreen: React.FC = () => {
  const { app, colors, isDarkMode, themeMode, hapticsEnabled, t } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [items, setItems] = useState<UnifiedBinItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  // Search, Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<BinSourceFilter>('all');
  const [typeFilter, setTypeFilter] = useState<BinTypeFilter>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all'); // 'all' or 'YYYY-MM'
  const [sortBy, setSortBy] = useState<BinSortOption>('deleted_desc');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Multi-Select State
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const isSelectionMode = selectedUids.length > 0;

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [deletedTxs, deletedExps] = await Promise.all([
        app.transactionRepo.getAllDeletedTransactions(),
        app.expenseRepo.getAllDeletedExpenses(),
      ]);

      const activeTxs = [];
      for (const t of deletedTxs) {
        if (isExpiredInBin(t.deletedAt)) {
          await app.transactionRepo.deleteTransaction(t.id);
        } else {
          activeTxs.push(t);
        }
      }

      const activeExps = [];
      for (const e of deletedExps) {
        if (isExpiredInBin(e.deletedAt)) {
          await app.expenseRepo.permanentDeleteExpense(e.id);
        } else {
          activeExps.push(e);
        }
      }

      const txItems: UnifiedBinItem[] = activeTxs.map((t) => ({
        uid: `tx_${t.id}`,
        rawId: t.id,
        source: 'individual',
        entityName: t.customerName || 'Customer',
        entitySub: t.type === 'gave' ? 'You Gave' : 'You Received',
        txType: t.type,
        amount: t.amount,
        rawNote: t.note || '',
        entryDate: t.transactionDate || t.createdAt,
        deletedAt: t.deletedAt || t.updatedAt || t.createdAt,
      }));

      const expItems: UnifiedBinItem[] = activeExps.map((e) => ({
        uid: `exp_${e.id}`,
        rawId: e.id,
        source: 'group',
        entityName: e.groupTitle || 'Circle',
        entitySub: e.category || 'Group Expense',
        amount: e.totalAmount,
        rawNote: e.description || '',
        entryDate: e.expenseDate || e.createdAt,
        deletedAt: e.deletedAt || e.updatedAt || e.createdAt,
      }));

      setItems([...txItems, ...expItems]);
    } catch (err) {
      console.warn('Failed to load unified recycle bin:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Available months across all deleted items + current year months so month names always show
  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    const now = new Date();
    const cy = now.getFullYear();
    for (let m = 1; m <= now.getMonth() + 1; m++) {
      keys.add(`${cy}-${String(m).padStart(2, '0')}`);
    }
    items.forEach((item) => {
      const k = getMonthKey(item.deletedAt) || getMonthKey(item.entryDate);
      if (k) keys.add(k);
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (typeFilter === 'gave' && item.txType !== 'gave') return false;
      if (typeFilter === 'got' && item.txType !== 'got') return false;
      if (typeFilter === 'expense' && item.source !== 'group') return false;

      if (monthFilter !== 'all') {
        const delMonth = getMonthKey(item.deletedAt);
        const entryMonth = getMonthKey(item.entryDate);
        if (delMonth !== monthFilter && entryMonth !== monthFilter) return false;
      }

      if (q) {
        const meta = extractTransactionMetaFromNote(item.rawNote);
        const hay = `${item.entityName} ${item.entitySub || ''} ${meta.cleanText} ${item.rawNote} ${item.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'deleted_asc':
          return new Date(a.deletedAt).getTime() - new Date(b.deletedAt).getTime();
        case 'amount_desc':
          return b.amount - a.amount;
        case 'amount_asc':
          return a.amount - b.amount;
        case 'entry_desc':
          return new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime();
        case 'deleted_desc':
        default:
          return new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime();
      }
    });

    return list;
  }, [items, sourceFilter, typeFilter, monthFilter, searchQuery, sortBy]);

  const activeFilterCount =
    (sourceFilter !== 'all' ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (monthFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'deleted_desc' ? 1 : 0);

  const restoreSingle = async (item: UnifiedBinItem) => {
    if (!app) return;
    if (item.source === 'individual') {
      await app.transactionRepo.restoreTransaction(item.rawId);
    } else {
      await app.expenseRepo.restoreExpense(item.rawId);
    }
  };

  const deleteSinglePermanently = async (item: UnifiedBinItem) => {
    if (!app) return;
    if (item.source === 'individual') {
      await app.transactionRepo.deleteTransaction(item.rawId);
    } else {
      await app.expenseRepo.permanentDeleteExpense(item.rawId);
    }
  };

  const handleRestore = async (item: UnifiedBinItem) => {
    setIsProcessing(true);
    try {
      await restoreSingle(item);
      await loadData();
      Alert.alert(
        'Restored',
        item.source === 'individual'
          ? 'Transaction restored to customer ledger.'
          : 'Expense restored to active Circle cycle.'
      );
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to restore item');
    } finally {
      setIsProcessing(false);
    }
  };

  const executePermanentDelete = async (item: UnifiedBinItem) => {
    setIsProcessing(true);
    try {
      await deleteSinglePermanently(item);
      await loadData();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete item');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePermanentDelete = (item: UnifiedBinItem) => {
    const msg = 'This action cannot be undone. The entry will be permanently erased from this device.';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Permanently Delete?\n\n${msg}`)) {
        void executePermanentDelete(item);
      }
      return;
    }
    Alert.alert('Permanently Delete?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Permanently', style: 'destructive', onPress: () => void executePermanentDelete(item) },
    ]);
  };

  // Multi-select handlers
  const toggleSelect = (uid: string) => {
    setSelectedUids((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const handleLongPress = (uid: string) => {
    if (hapticsEnabled && Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setSelectedUids((prev) => (prev.includes(uid) ? prev : [...prev, uid]));
  };

  const handleSelectAll = () => {
    const visibleUids = filteredItems.map((i) => i.uid);
    const allSelected = visibleUids.length > 0 && visibleUids.every((u) => selectedUids.includes(u));
    if (allSelected) {
      setSelectedUids([]);
    } else {
      setSelectedUids(visibleUids);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedUids.length === 0) return;
    setIsProcessing(true);
    try {
      const targets = items.filter((i) => selectedUids.includes(i.uid));
      for (const item of targets) {
        await restoreSingle(item);
      }
      const count = targets.length;
      setSelectedUids([]);
      await loadData();
      Alert.alert('Restored', `${count} ${count === 1 ? 'item' : 'items'} restored successfully.`);
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to restore selected items');
    } finally {
      setIsProcessing(false);
    }
  };

  const executeBulkDelete = async () => {
    if (selectedUids.length === 0) return;
    setIsProcessing(true);
    try {
      const targets = items.filter((i) => selectedUids.includes(i.uid));
      for (const item of targets) {
        await deleteSinglePermanently(item);
      }
      setSelectedUids([]);
      await loadData();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete selected items');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedUids.length === 0) return;
    const msg = `Permanently delete ${selectedUids.length} selected ${selectedUids.length === 1 ? 'item' : 'items'}? This cannot be undone.`;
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

  const handleEmptyAll = () => {
    if (filteredItems.length === 0) return;
    const msg = `Permanently delete all ${filteredItems.length} shown ${filteredItems.length === 1 ? 'item' : 'items'}? This cannot be undone.`;
    const run = async () => {
      setIsProcessing(true);
      try {
        for (const item of filteredItems) {
          await deleteSinglePermanently(item);
        }
        setSelectedUids([]);
        await loadData();
      } catch (err: unknown) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to empty bin');
      } finally {
        setIsProcessing(false);
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Empty Bin?\n\n${msg}`)) void run();
      return;
    }
    Alert.alert('Empty Bin?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Empty All', style: 'destructive', onPress: () => void run() },
    ]);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={5} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((i) => selectedUids.includes(i.uid));

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      {/* Header */}
      <View style={[styles.headerBar, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        {isSelectionMode ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setSelectedUids([])}
                style={[styles.selectCloseBtn, { backgroundColor: colors.surface2 }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.inkPrimary }}>✕</Text>
              </TouchableOpacity>
              <Text style={[styles.title, { color: colors.inkPrimary }]}>
                {selectedUids.length} selected
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleSelectAll}
              style={[styles.selectAllBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.selectAllText, { color: colors.brandPrimary }]}>
                {allVisibleSelected ? 'Deselect All' : 'Select All'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View>
              <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
                Unified Recycle Bin
              </Text>
              <HandDrawnUnderline width={135} height={6} color={colors.liabilityPrimary} style={{ marginTop: 2, marginBottom: 2 }} />
              <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
                {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'} • Hold any item to select
              </Text>
            </View>
            {filteredItems.length > 0 && (
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
                onPress={handleEmptyAll}
                disabled={isProcessing}
                activeOpacity={0.8}
              >
                <Text style={[styles.emptyBtnText, { color: colors.liabilityPrimary }]}>Empty</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* Search & Filter Controls */}
      <View style={[styles.controlsWrap, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.searchRow}>
          <TextInput
            style={[
              styles.searchInput,
              {
                backgroundColor: themeMode === 'pastel' ? '#F5F3FF' : colors.surface2,
                borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
                color: colors.inkPrimary,
              },
            ]}
            placeholder={t('bin.searchPlaceholder')}
            placeholderTextColor={colors.inkTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <TouchableOpacity
            style={[
              styles.filterModalBtn,
              {
                backgroundColor: activeFilterCount > 0 ? colors.brandTint : colors.surface2,
                borderColor: activeFilterCount > 0 ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}
            onPress={() => setShowFilterModal(true)}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterModalBtnText, { color: activeFilterCount > 0 ? colors.brandPrimary : colors.inkPrimary }]}>
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filter & Sort'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Source Pills: All | Individual | Groups */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {([
            { key: 'all', label: 'All' },
            { key: 'individual', label: 'Individual' },
            { key: 'group', label: 'Groups' },
          ] as Array<{ key: BinSourceFilter; label: string }>).map((tab) => {
            const active = sourceFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setSourceFilter(tab.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimary : colors.surface2,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.inkSecondary }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          {availableMonths.map((mk) => {
            const active = monthFilter === mk;
            return (
              <TouchableOpacity
                key={mk}
                onPress={() => setMonthFilter(active ? 'all' : mk)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandTint : colors.surface2,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? colors.brandPrimary : colors.inkSecondary }]}>
                  {formatMonthLabel(mk)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Deleted Items List */}
      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={[styles.listContent, isSelectionMode && { paddingBottom: bottomInset + 84 }]}
        ListEmptyComponent={
          <EmptyStateView
            icon="🗑️"
            title={t('bin.emptyTitle')}
            description={
              activeFilterCount > 0 || searchQuery.trim()
                ? 'No deleted transactions match your active filters.'
                : t('bin.emptyDesc')
            }
          />
        }
        renderItem={({ item }) => {
          const isSelected = selectedUids.includes(item.uid);
          const isIndividual = item.source === 'individual';
          const isGave = item.txType === 'gave';
          const badgeColor = isIndividual
            ? isGave
              ? colors.liabilityPrimary
              : colors.assetPrimary
            : colors.brandPrimary;

          const deletedDateStr = item.deletedAt
            ? new Date(item.deletedAt).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Recently';

          const meta = extractTransactionMetaFromNote(item.rawNote);

          return (
            <TouchableOpacity
              activeOpacity={0.85}
              onLongPress={() => handleLongPress(item.uid)}
              onPress={() => {
                if (isSelectionMode) toggleSelect(item.uid);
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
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
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <View
                        style={[
                          styles.sourcePill,
                          {
                            backgroundColor: isIndividual ? colors.surface2 : colors.brandTint,
                            borderColor: isIndividual ? colors.borderSubtle : colors.brandPrimary,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sourcePillText,
                            { color: isIndividual ? colors.inkSecondary : colors.brandPrimary },
                          ]}
                        >
                          {isIndividual ? 'Individual' : 'Group'}
                        </Text>
                      </View>
                      <Text style={[styles.entityName, { color: colors.inkPrimary }]} numberOfLines={1}>
                        {item.entityName}
                      </Text>
                    </View>
                    <Text style={[styles.typeBadge, { color: badgeColor, marginTop: 4 }]}>
                      {item.entitySub}
                    </Text>
                  </View>
                </View>

                <View style={styles.dateCol}>
                  <Text style={[styles.amount, { color: colors.inkPrimary }]}>
                    {formatCurrency(item.amount)}
                  </Text>
                  <Text style={[styles.dateText, { color: colors.inkTertiary }]}>
                    Del {deletedDateStr}
                  </Text>
                  <Text
                    style={[
                      styles.remainingText,
                      {
                        color:
                          getRemainingBinDays(item.deletedAt) <= 5
                            ? colors.liabilityPrimary
                            : colors.inkTertiary,
                      },
                    ]}
                  >
                    ⏳ {formatRemainingBinDays(item.deletedAt)}
                  </Text>
                </View>
              </View>

              {(meta.paymentApp || meta.cleanText) && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  {meta.paymentApp ? <PaymentAppIcon id={meta.paymentApp} size={15} /> : null}
                  {meta.cleanText ? (
                    <Text style={[styles.noteText, { color: colors.inkSecondary }]} numberOfLines={2}>
                      {meta.cleanText}
                    </Text>
                  ) : null}
                </View>
              )}

              {!isSelectionMode && (
                <View style={[styles.cardActions, { borderTopColor: colors.borderSubtle }]}>
                  <TouchableOpacity
                    style={[styles.btn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
                    onPress={() => handleRestore(item)}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.btnText, { color: colors.brandPrimary }]}>{t('bin.restore')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
                    onPress={() => handlePermanentDelete(item)}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.btnText, { color: colors.liabilityPrimary }]}>{t('bin.deleteForever')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </TouchableOpacity>
          );
        }}
      />

      {/* Sticky Bulk Action Bar */}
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
              Restore ({selectedUids.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.bulkBtn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
            onPress={handleBulkDelete}
            disabled={isProcessing}
            activeOpacity={0.8}
          >
            <Text style={[styles.bulkBtnText, { color: colors.liabilityPrimary }]}>
              Delete ({selectedUids.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Filter & Sort Modal */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.modalCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Filter &amp; Sort Bin</Text>
              <TouchableOpacity
                onPress={() => setShowFilterModal(false)}
                style={[styles.selectCloseBtn, { backgroundColor: colors.surface2 }]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.inkSecondary }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <Text style={[styles.filterSectionLabel, { color: colors.inkTertiary }]}>SOURCE</Text>
              <View style={styles.optionWrap}>
                {([
                  { key: 'all', label: 'All Sources' },
                  { key: 'individual', label: 'Individual (Khata)' },
                  { key: 'group', label: 'Groups (Circles)' },
                ] as Array<{ key: BinSourceFilter; label: string }>).map((opt) => {
                  const active = sourceFilter === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setSourceFilter(opt.key)}
                      style={[
                        styles.optionPill,
                        {
                          backgroundColor: active ? colors.brandTint : colors.surface2,
                          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.optionPillText, { color: active ? colors.brandPrimary : colors.inkPrimary }]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.filterSectionLabel, { color: colors.inkTertiary }]}>ENTRY TYPE</Text>
              <View style={styles.optionWrap}>
                {([
                  { key: 'all', label: 'All Types' },
                  { key: 'gave', label: 'You Gave' },
                  { key: 'got', label: 'You Received' },
                  { key: 'expense', label: 'Group Expenses' },
                ] as Array<{ key: BinTypeFilter; label: string }>).map((opt) => {
                  const active = typeFilter === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setTypeFilter(opt.key)}
                      style={[
                        styles.optionPill,
                        {
                          backgroundColor: active ? colors.brandTint : colors.surface2,
                          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.optionPillText, { color: active ? colors.brandPrimary : colors.inkPrimary }]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.filterSectionLabel, { color: colors.inkTertiary }]}>MONTH</Text>
              <View style={styles.optionWrap}>
                <TouchableOpacity
                  onPress={() => setMonthFilter('all')}
                  style={[
                    styles.optionPill,
                    {
                      backgroundColor: monthFilter === 'all' ? colors.brandTint : colors.surface2,
                      borderColor: monthFilter === 'all' ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.optionPillText, { color: monthFilter === 'all' ? colors.brandPrimary : colors.inkPrimary }]}>
                    All Months
                  </Text>
                </TouchableOpacity>
                {availableMonths.map((mk) => {
                  const active = monthFilter === mk;
                  return (
                    <TouchableOpacity
                      key={mk}
                      onPress={() => setMonthFilter(mk)}
                      style={[
                        styles.optionPill,
                        {
                          backgroundColor: active ? colors.brandTint : colors.surface2,
                          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.optionPillText, { color: active ? colors.brandPrimary : colors.inkPrimary }]}>
                        {formatMonthLabel(mk)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.filterSectionLabel, { color: colors.inkTertiary }]}>SORT BY</Text>
              <View style={styles.optionWrap}>
                {([
                  { key: 'deleted_desc', label: 'Newest Deleted' },
                  { key: 'deleted_asc', label: 'Oldest Deleted' },
                  { key: 'amount_desc', label: 'Highest Amount' },
                  { key: 'amount_asc', label: 'Lowest Amount' },
                  { key: 'entry_desc', label: 'Latest Entry Date' },
                ] as Array<{ key: BinSortOption; label: string }>).map((opt) => {
                  const active = sortBy === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setSortBy(opt.key)}
                      style={[
                        styles.optionPill,
                        {
                          backgroundColor: active ? colors.brandTint : colors.surface2,
                          borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.optionPillText, { color: active ? colors.brandPrimary : colors.inkPrimary }]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={[styles.modalFooterRow, { borderTopColor: colors.borderSubtle }]}>
              <TouchableOpacity
                style={[styles.modalActionBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  setSourceFilter('all');
                  setTypeFilter('all');
                  setMonthFilter('all');
                  setSortBy('deleted_desc');
                }}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.inkSecondary }}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalActionBtn, { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary }]}
                onPress={() => setShowFilterModal(false)}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 17, fontWeight: '800' },
  subTitle: { fontSize: 12, marginTop: 2 },
  emptyBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 12,
  },
  emptyBtnText: { fontSize: 12, fontWeight: '700' },
  controlsWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  filterModalBtn: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterModalBtnText: { fontSize: 12.5, fontWeight: '700' },
  chipRow: { gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  listContent: { padding: 16, paddingBottom: 40 },
  card: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  sourcePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  sourcePillText: { fontSize: 10, fontWeight: '800' },
  entityName: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  typeBadge: { fontSize: 11.5, fontWeight: '700' },
  dateCol: { alignItems: 'flex-end', marginLeft: 8 },
  amount: { fontSize: 16, fontWeight: '800' },
  dateText: { fontSize: 11, marginTop: 2 },
  remainingText: { fontSize: 10.5, fontWeight: '700', marginTop: 2 },
  noteText: { fontSize: 13, fontStyle: 'italic', flex: 1 },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  btn: {
    flex: 1,
    paddingVertical: 9,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  btnText: { fontSize: 12.5, fontWeight: '700' },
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
  selectAllText: { fontSize: 12, fontWeight: '700' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxTick: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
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
  bulkBtnText: { fontSize: 13.5, fontWeight: '800' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  filterSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 12,
    marginBottom: 8,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  optionPillText: { fontSize: 12.5, fontWeight: '700' },
  modalFooterRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  modalActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
  },
});
