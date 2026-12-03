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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { ExpenseCycle } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MonthlyHistory'>;

export const MonthlyHistoryScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, colors, isDarkMode, themeMode } = useApp();

  const [archivedCycles, setArchivedCycles] = useState<ExpenseCycle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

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

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <OfflineBanner />

      <View style={[styles.header, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        <Text style={[styles.headerTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          Certified History
        </Text>
        <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
          Permanent record of all zeroed and finalized expense periods.
        </Text>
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
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const closedParsed = item.closedDate ? new Date(item.closedDate) : null;
            const closedLabel =
              closedParsed && !Number.isNaN(closedParsed.getTime())
                ? closedParsed.toLocaleDateString()
                : 'Past Period';

            return (
              <TouchableOpacity
                style={[
                  styles.cycleCard,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                ]}
                onPress={() => navigation.navigate('HistoricalReport', { cycleId: item.id })}
                activeOpacity={0.7}
              >
                <View style={styles.cycleHeaderRow}>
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
                    View Report ›
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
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

