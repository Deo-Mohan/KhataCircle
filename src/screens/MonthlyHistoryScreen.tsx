/**
 * KhataCircle — Permanent Monthly History Catalog
 * Screen 25 specification: Timeline catalog of all zeroed, finalized,
 * and permanently archived cycles with audit hashes.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  RefreshControl,
  Alert,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { ExpenseCycle } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MonthlyHistory'>;

export const MonthlyHistoryScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, colors, isDarkMode, themeMode, hapticsEnabled } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [archivedCycles, setArchivedCycles] = useState<ExpenseCycle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isSelectionMode = selectedIds.length > 0;

  const loadHistory = useCallback(async () => {
    if (!app) return;
    try {
      const rows = await app.db.all<Record<string, unknown>>(
        `SELECT * FROM expense_cycles WHERE status = 'archived' ORDER BY closed_date DESC`
      );
      const mapped: ExpenseCycle[] = rows.map((r) => {
        let totalSpending = Number(r.totalSpending ?? r.total_spending ?? 0);
        const rawSnapshot = (r.settlementSnapshot ?? r.settlement_snapshot) as string | undefined;
        if (!totalSpending && rawSnapshot) {
          try {
            const snap = JSON.parse(rawSnapshot) as { totalSpending?: number };
            if (snap.totalSpending) totalSpending = Number(snap.totalSpending) || 0;
          } catch {
            // ignore malformed snapshot
          }
        }
        const rawTitle = String(r.cycleTitle ?? r.cycle_title ?? 'Archived Cycle');
        const cycleTitle = rawTitle.replace(/\s*\(Active\)\s*$/i, ' (Closed)');
        return {
          id: String(r.id ?? ''),
          groupId: String(r.groupId ?? r.group_id ?? ''),
          cycleNumber: Number(r.cycleNumber ?? r.cycle_number ?? 1),
          cycleTitle,
          startDate: String(r.startDate ?? r.start_date ?? ''),
          closedDate: (r.closedDate ?? r.closed_date) as string | undefined,
          status: 'archived',
          totalSpending,
          settlementSnapshot: rawSnapshot,
          syncStatus: String(r.syncStatus ?? r.sync_status ?? 'pending') as ExpenseCycle['syncStatus'],
          createdAt: String(r.createdAt ?? r.created_at ?? ''),
          updatedAt: String(r.updatedAt ?? r.updated_at ?? ''),
        };
      });
      setArchivedCycles(mapped);
    } catch (err) {
      console.warn('Failed to load past cycles history:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [app]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const onRefresh = () => {
    setIsRefreshing(true);
    void loadHistory();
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
    if (selectedIds.length === archivedCycles.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(archivedCycles.map((c) => c.id));
    }
  };

  const executeDeleteSelected = async () => {
    if (!app || selectedIds.length === 0) return;
    setIsDeleting(true);
    try {
      await app.historicalReportService.deleteArchivedCycles(selectedIds);
      setSelectedIds([]);
      await loadHistory();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete past cycle reports');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const msg = `Permanently delete ${selectedIds.length} past cycle ${selectedIds.length === 1 ? 'report' : 'reports'}? This cannot be undone.`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Delete Past Cycle Reports?\n\n${msg}`)) {
        void executeDeleteSelected();
      }
      return;
    }
    Alert.alert('Delete Past Cycle Reports?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Permanently', style: 'destructive', onPress: () => void executeDeleteSelected() },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <View style={[styles.header, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        {isSelectionMode ? (
          <View style={styles.selectionHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setSelectedIds([])}
                style={[styles.selectCloseBtn, { backgroundColor: colors.surface2 }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.inkPrimary }}>✕</Text>
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { color: colors.inkPrimary, fontSize: 17 }]}>
                {selectedIds.length} selected
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleSelectAll}
              style={[styles.selectAllBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.selectAllText, { color: colors.brandPrimary }]}>
                {selectedIds.length === archivedCycles.length ? 'Deselect All' : 'Select All'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={[styles.headerTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
              Certified History
            </Text>
            <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
              Permanent record of zeroed periods • Hold a report to select &amp; delete
            </Text>
          </>
        )}
      </View>

      {isLoading && !isRefreshing ? (
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      ) : archivedCycles.length === 0 ? (
        <EmptyStateView
          icon="📜"
          showPiggyBank
          title="No Archived Cycles Yet"
          description="When you close an active cycle using the ZERO feature, its certified summary and audit history will be permanently preserved here."
        />
      ) : (
        <FlatList
          data={archivedCycles}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
          contentContainerStyle={[styles.listContent, isSelectionMode && { paddingBottom: bottomInset + 84 }]}
          renderItem={({ item }) => {
            const isSelected = selectedIds.includes(item.id);
            const closedParsed = item.closedDate ? new Date(item.closedDate) : null;
            const closedLabel =
              closedParsed && !Number.isNaN(closedParsed.getTime())
                ? closedParsed.toLocaleDateString()
                : 'Past Period';

            return (
              <TouchableOpacity
                style={[
                  styles.cycleCard,
                  {
                    backgroundColor: isSelected ? colors.brandTint : colors.surface1,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}
                onLongPress={() => handleLongPress(item.id)}
                onPress={() => {
                  if (isSelectionMode) {
                    toggleSelect(item.id);
                  } else {
                    navigation.navigate('HistoricalReport', { cycleId: item.id });
                  }
                }}
                activeOpacity={0.75}
              >
                <View style={styles.cycleHeaderRow}>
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
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.cycleTitle, { color: colors.inkPrimary }]}>
                      {item.cycleTitle}
                    </Text>
                    <Text style={[styles.closedDate, { color: colors.inkSecondary }]}>
                      Finalized on {closedLabel}
                    </Text>
                  </View>
                  <View style={[styles.certifiedBadge, { backgroundColor: colors.brandTint }]}>
                    <Text style={[styles.certifiedText, { color: colors.brandPrimary }]}>
                      🔒 Certified
                    </Text>
                  </View>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

                <View style={styles.metricsRow}>
                  <View>
                    <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>
                      TOTAL ARCHIVED SPEND
                    </Text>
                    <Text style={[styles.metricValue, { color: colors.inkPrimary }]}>
                      {formatCurrency(item.totalSpending || 0)}
                    </Text>
                  </View>
                  <Text style={[styles.viewReportText, { color: colors.brandPrimary }]}>
                    {isSelectionMode ? (isSelected ? 'Selected' : 'Tap to select') : 'View Report ›'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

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
            style={[styles.bulkBtn, { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }]}
            onPress={handleDeleteSelected}
            disabled={isDeleting}
            activeOpacity={0.8}
          >
            <Text style={[styles.bulkBtnText, { color: colors.liabilityPrimary }]}>
              Delete Selected ({selectedIds.length})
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
    backgroundColor: theme.colors.light.canvas,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: theme.colors.light.surface1,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.light.borderSubtle,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  headerSub: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  selectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  bulkBtn: {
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
  cycleCard: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  cycleHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cycleTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  closedDate: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
  },
  certifiedBadge: {
    backgroundColor: theme.colors.light.brandTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  certifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.light.surface2,
    marginVertical: 12,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.light.inkTertiary,
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    marginTop: 2,
  },
  viewReportText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.brandPrimary,
  },
});

