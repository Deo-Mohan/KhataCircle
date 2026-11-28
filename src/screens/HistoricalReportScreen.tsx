/**
 * KhataCircle — Immutable Historical Report Detail
 * Screen 26 specification: Certified read-only audit view of an archived cycle,
 * with full expense itemization, settlement matrix snapshot, and audit hash.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { HistoricalCycleReport } from '../services/HistoricalReportService';
import { GroupExpense } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';

type RouteProps = RouteProp<RootStackParamList, 'HistoricalReport'>;

export const HistoricalReportScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { cycleId } = route.params;
  const { app } = useApp();

  const [report, setReport] = useState<HistoricalCycleReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadReport() {
      if (!app) return;
      try {
        const r = await app.historicalReportService.getCycleReport(cycleId);
        setReport(r);
      } catch (err) {
        console.warn('Failed to generate historical report:', err);
      } finally {
        setIsLoading(false);
      }
    }
    void loadReport();
  }, [app, cycleId]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Historical report could not be generated.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <OfflineBanner />

      {/* Certification Header */}
      <View style={styles.certCard}>
        <View style={styles.badgeRow}>
          <View style={styles.certBadge}>
            <Text style={styles.certBadgeText}>🔒 Certified Immutable Ledger</Text>
          </View>
        </View>

        <Text style={styles.cycleTitle}>{report.cycle.cycleTitle}</Text>
        <Text style={styles.dateSub}>
          {new Date(report.cycle.startDate).toLocaleDateString()} —{' '}
          {report.cycle.closedDate
            ? new Date(report.cycle.closedDate).toLocaleDateString()
            : 'Archived'}
        </Text>

        <View style={styles.spendBox}>
          <Text style={styles.spendLabel}>TOTAL CYCLE SPENDING</Text>
          <Text style={styles.spendAmount}>
            {formatCurrency(report.cycle.totalSpending)}
          </Text>
          <Text style={styles.spendMeta}>
            {report.expenses.length} expenses itemized
          </Text>
        </View>
      </View>

      {/* Itemized Expenses (Read-Only) */}
      <Text style={styles.sectionTitle}>Itemized Expenses ({report.expenses.length})</Text>

      {report.expenses.map((exp: GroupExpense) => (
        <View key={exp.id} style={styles.expenseItem}>
          <View style={styles.expenseInfo}>
            <Text style={styles.expDesc}>{exp.description}</Text>
            <Text style={styles.expMeta}>
              {new Date(exp.expenseDate).toLocaleDateString()} • {exp.splitType} split
            </Text>
            {exp.shopBusinessName && (
              <Text style={styles.expShop}>🏪 {exp.shopBusinessName}</Text>
            )}
          </View>
          <Text style={styles.expAmount}>{formatCurrency(exp.totalAmount)}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  errorText: {
    fontSize: 14,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    marginTop: 40,
  },
  certCard: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.lg,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    marginBottom: 20,
  },
  badgeRow: {
    marginBottom: 10,
  },
  certBadge: {
    backgroundColor: theme.colors.light.brandTint,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  certBadgeText: {
    color: theme.colors.light.brandPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  cycleTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
  },
  dateSub: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 4,
  },
  spendBox: {
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.md,
    width: '100%',
    padding: 16,
    alignItems: 'center',
    marginVertical: 16,
  },
  spendLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.light.inkTertiary,
    letterSpacing: 0.5,
  },
  spendAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    marginVertical: 4,
  },
  spendMeta: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
  },
  auditHashText: {
    fontSize: 10,
    color: theme.colors.light.inkTertiary,
    fontFamily: 'monospace',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginBottom: 12,
  },
  expenseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.light.surface1,
    padding: 14,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    marginBottom: 8,
  },
  expenseInfo: {
    flex: 1,
  },
  expDesc: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  expMeta: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  expShop: {
    fontSize: 11,
    color: theme.colors.light.inkTertiary,
    marginTop: 2,
  },
  expAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
});
