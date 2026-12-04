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
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { HistoricalCycleReport } from '../services/HistoricalReportService';
import { GroupExpense } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';

type RouteProps = RouteProp<RootStackParamList, 'HistoricalReport'>;

export const HistoricalReportScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { cycleId } = route.params;
  const { app, colors, isDarkMode, themeMode } = useApp();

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
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas }]}>
        <Text style={[styles.errorText, { color: colors.inkSecondary }]}>Historical report could not be generated.</Text>
      </View>
    );
  }

  const formatSafeDate = (iso?: string, fallback = 'Archived'): string => {
    if (!iso) return fallback;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={styles.content}
    >
      <OfflineBanner />

      {/* Certification Header */}
      <View style={[styles.certCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.badgeRow}>
          <View style={[styles.certBadge, { backgroundColor: colors.brandTint }]}>
            <Text style={[styles.certBadgeText, { color: colors.brandPrimary }]}>
              🔒 Certified Immutable Ledger
            </Text>
          </View>
        </View>

        <Text style={[styles.cycleTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          {report.cycle.cycleTitle}
        </Text>
        <Text style={[styles.dateSub, { color: colors.inkSecondary }]}>
          {formatSafeDate(report.cycle.startDate, 'Cycle Start')} —{' '}
          {formatSafeDate(report.cycle.closedDate, 'Archived')}
        </Text>

        <View
          style={[
            styles.spendBox,
            { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.spendLabel, { color: colors.inkTertiary }]}>TOTAL CYCLE SPENDING</Text>
          <Text style={[styles.spendAmount, { color: colors.inkPrimary }]}>
            {formatCurrency(report.cycle.totalSpending || 0)}
          </Text>
          <Text style={[styles.spendMeta, { color: colors.inkSecondary }]}>
            {report.expenses.length} expenses itemized
          </Text>
        </View>
      </View>

      {/* Itemized Expenses (Read-Only) */}
      <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
        Itemized Expenses ({report.expenses.length})
      </Text>

      {report.expenses.map((exp: GroupExpense) => (
        <View
          key={exp.id}
          style={[
            styles.expenseItem,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.expenseInfo}>
            {(() => {
              const descMeta = extractTransactionMetaFromNote(exp.description);
              return (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {descMeta.paymentApp ? <PaymentAppIcon id={descMeta.paymentApp} size={15} /> : null}
                  <Text style={[styles.expDesc, { color: colors.inkPrimary, flex: 1 }]}>
                    {descMeta.cleanText || exp.description}
                  </Text>
                </View>
              );
            })()}
            <Text style={[styles.expMeta, { color: colors.inkSecondary }]}>
              {formatSafeDate(exp.expenseDate, 'Recorded')} • {exp.splitType} split
            </Text>
            {exp.shopBusinessName && (
              <Text style={[styles.expShop, { color: colors.inkTertiary }]}>
                🏪 {exp.shopBusinessName}
              </Text>
            )}
          </View>
          <Text style={[styles.expAmount, { color: colors.inkPrimary }]}>
            {formatCurrency(exp.totalAmount || 0)}
          </Text>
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
