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
  ActivityIndicator,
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

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MonthlyHistory'>;

export const MonthlyHistoryScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app } = useApp();

  const [archivedCycles, setArchivedCycles] = useState<ExpenseCycle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!app) return;
    try {
      const rows = await app.db.all<ExpenseCycle>(
        `SELECT * FROM expense_cycles WHERE status = 'archived' ORDER BY closed_date DESC`
      );
      setArchivedCycles(rows);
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
    <View style={styles.container}>
      <OfflineBanner />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Certified History</Text>
        <Text style={styles.headerSub}>
          Permanent record of all zeroed and finalized expense periods.
        </Text>
      </View>

      {isLoading && !isRefreshing ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={theme.colors.light.brandPrimary} />
      ) : archivedCycles.length === 0 ? (
        <EmptyStateView
          icon="📜"
          title="No Archived Cycles Yet"
          description="When you close an active cycle using the ZERO feature, its certified summary and audit history will be permanently preserved here."
        />
      ) : (
        <FlatList
          data={archivedCycles}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.cycleCard}
              onPress={() => navigation.navigate('HistoricalReport', { cycleId: item.id })}
              activeOpacity={0.7}
            >
              <View style={styles.cycleHeaderRow}>
                <View>
                  <Text style={styles.cycleTitle}>{item.cycleTitle}</Text>
                  <Text style={styles.closedDate}>
                    Finalized on{' '}
                    {item.closedDate
                      ? new Date(item.closedDate).toLocaleDateString()
                      : 'Past Period'}
                  </Text>
                </View>
                <View style={styles.certifiedBadge}>
                  <Text style={styles.certifiedText}>🔒 Certified</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricsRow}>
                <View>
                  <Text style={styles.metricLabel}>TOTAL ARCHIVED SPEND</Text>
                  <Text style={styles.metricValue}>{formatCurrency(item.totalSpending)}</Text>
                </View>
                <Text style={styles.viewReportText}>View Report ›</Text>
              </View>
            </TouchableOpacity>
          )}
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

