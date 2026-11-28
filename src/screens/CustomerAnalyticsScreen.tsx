/**
 * KhataCircle — Customer Analytics & PDF Report Screen
 * Features:
 * 1. Financial summary hero cards (Total Gave, Total Received, Net Standing)
 * 2. Visual monthly activity trend bars
 * 3. Date filters: All Time, This Month, 3 Months, 6 Months, This Year
 * 4. PDF Generation & Native Share button
 * 5. Quick link to Customer Recycle Bin
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import Svg, { Circle as SvgCircle, G, Text as SvgText } from 'react-native-svg';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { Customer, PersonalTransaction } from '../types/index';
import { CustomerAnalyticsSummary, AnalyticsDateFilter } from '../services/CustomerAnalyticsEngine';
import { ReportService } from '../services/ReportService';
import { ExportService } from '../services/ExportService';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { AnalyticsBarChart, BarChartDataPoint, BarChartSeries } from '../components/AnalyticsBarChart';

type RouteProps = RouteProp<RootStackParamList, 'CustomerAnalytics'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const CustomerAnalyticsScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { customerId } = route.params;
  const { app } = useApp();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [analytics, setAnalytics] = useState<CustomerAnalyticsSummary | null>(null);
  const [transactions, setTransactions] = useState<PersonalTransaction[]>([]);
  const [filter, setFilter] = useState<AnalyticsDateFilter>('all');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isExportingTally, setIsExportingTally] = useState<boolean>(false);
  const [chartMode, setChartMode] = useState<'grouped' | 'stacked'>('grouped');

  const barChartData: BarChartDataPoint[] = useMemo(() => {
    if (!analytics?.monthlyTrend || analytics.monthlyTrend.length === 0) return [];
    return analytics.monthlyTrend.map((m) => ({
      monthLabel: m.month,
      values: {
        gave: m.gave,
        got: m.got,
      },
    }));
  }, [analytics?.monthlyTrend]);

  const barSeries: BarChartSeries[] = [
    { key: 'gave', label: 'You Gave', color: '#EF4444' },
    { key: 'got', label: 'You Received', color: '#10B981' },
  ];

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [cust, stats, txs] = await Promise.all([
        app.customerRepo.getCustomerById(customerId),
        app.customerAnalyticsEngine.getCustomerAnalytics(customerId, filter),
        app.transactionRepo.getTransactionsByCustomer(customerId),
      ]);
      setCustomer(cust);
      setAnalytics(stats);
      setTransactions(txs);
    } catch (err) {
      console.warn('Failed to load customer analytics:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, customerId, filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Sort transactions: latest date on top, if same date latest time first
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const dateDiff = new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [transactions]);

  const handleGeneratePdf = async () => {
    if (!customer || !analytics) return;
    if (analytics.transactionCount === 0) {
      Alert.alert('No Data', 'Add transactions for this customer before generating a PDF report.');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const periodLabel =
        filter === 'this_month'
          ? 'This Month'
          : filter === '3_months'
          ? 'Last 3 Months'
          : filter === '6_months'
          ? 'Last 6 Months'
          : filter === 'this_year'
          ? 'This Year'
          : 'All Time';

      const uri = await ReportService.generateCustomerPdfReport({
        customerName: customer.name,
        phoneNumber: customer.phoneNumber,
        periodLabel,
        analytics,
        transactions: sortedTransactions,
      });

      await ReportService.sharePdf(uri);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate PDF';
      Alert.alert('PDF Error', msg);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!customer || sortedTransactions.length === 0) {
      Alert.alert('No Data', 'No transactions found to export.');
      return;
    }
    setIsExportingExcel(true);
    try {
      const csv = ExportService.exportCustomerToCsv(customer, sortedTransactions);
      const cleanName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Khata_${cleanName}_${new Date().toISOString().slice(0, 10)}.csv`;
      await ExportService.downloadOrShareFile({
        content: csv,
        filename,
        mimeType: 'text/csv',
        dialogTitle: `Export ${customer.name} Ledger to Excel`,
      });
      if (Platform.OS === 'web') {
        Alert.alert('Download Started 📊', `Excel CSV file "${filename}" downloaded.`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to export CSV';
      Alert.alert('Export Error', msg);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportTally = async () => {
    if (!customer || sortedTransactions.length === 0) {
      Alert.alert('No Data', 'No transactions found to export.');
      return;
    }
    setIsExportingTally(true);
    try {
      const xml = ExportService.exportCustomerToTallyXml(customer, sortedTransactions);
      const cleanName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Tally_${cleanName}_${new Date().toISOString().slice(0, 10)}.xml`;
      await ExportService.downloadOrShareFile({
        content: xml,
        filename,
        mimeType: 'application/xml',
        dialogTitle: `Export ${customer.name} to Tally XML`,
      });
      if (Platform.OS === 'web') {
        Alert.alert('Download Started 🏛️', `Tally XML file "${filename}" downloaded. Ready to import into Tally!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to export Tally XML';
      Alert.alert('Export Error', msg);
    } finally {
      setIsExportingTally(false);
    }
  };

  const formatDateTime = (isoDate: string) => {
    try {
      const d = new Date(isoDate);
      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = monthNames[d.getMonth()];
      const year = d.getFullYear().toString().slice(-2);

      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const formattedHours = hours.toString().padStart(2, '0');

      return `${day} ${month} ${year} • ${formattedHours}:${minutes} ${ampm}`;
    } catch {
      return isoDate;
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  const netBalance = analytics?.netBalance || 0;
  const totalGave = analytics?.totalGave || 0;
  const totalGot = analytics?.totalGot || 0;
  const totalTurnover = totalGave + totalGot;
  const gavePercent = totalTurnover > 0 ? Math.round((totalGave / totalTurnover) * 100) : 0;
  const gotPercent = totalTurnover > 0 ? 100 - gavePercent : 0;
  const collectionRate = totalGave > 0 ? Math.min(100, Math.round((totalGot / totalGave) * 100)) : totalGot > 0 ? 100 : 0;

  const netStandingText =
    netBalance > 0
      ? `Customer Owes You ${formatCurrency(netBalance)}`
      : netBalance < 0
      ? `You Owe Customer ${formatCurrency(Math.abs(netBalance))}`
      : 'All Settled Up (₹0.00)';

  // Svg Donut calculations (radius 52, circumference ~326.73)
  const RADIUS = 52;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const gaveStrokeLength = (gavePercent / 100) * CIRCUMFERENCE;
  const gotStrokeLength = (gotPercent / 100) * CIRCUMFERENCE;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header Profile Title */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.custName}>{customer?.name || 'Customer'}</Text>
          <Text style={styles.headerSubtitle}>Ledger Analytics & Financial Visualizer</Text>
        </View>
        <TouchableOpacity
          style={styles.binBtn}
          onPress={() => navigation.navigate('CustomerRecycleBin', { customerId })}
        >
          <Text style={styles.binBtnText}>🗑️ Recycle Bin</Text>
        </TouchableOpacity>
      </View>

      {/* Date Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
        {[
          { key: 'all', label: 'All Time' },
          { key: 'this_month', label: 'This Month' },
          { key: '3_months', label: '3 Months' },
          { key: '6_months', label: '6 Months' },
          { key: 'this_year', label: 'This Year' },
        ].map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterPill, filter === f.key && styles.filterPillActive]}
            onPress={() => setFilter(f.key as AnalyticsDateFilter)}
          >
            <Text
              style={[styles.filterPillText, filter === f.key && styles.filterPillTextActive]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Hero Net Balance Card */}
      <View style={styles.heroCard}>
        <DecorativeCorner variant="brand" size={100} opacity={0.25} position="top-right" />
        <Text style={styles.heroSub}>NET FINANCIAL STANDING</Text>
        <Text
          style={[
            styles.heroAmount,
            { color: netBalance >= 0 ? '#10B981' : '#EF4444' },
          ]}
        >
          {formatCurrency(Math.abs(netBalance))}
        </Text>
        <View style={styles.heroStatusBadge}>
          <Text style={[styles.heroStatusNote, { color: netBalance >= 0 ? '#065F46' : '#991B1B' }]}>
            {netStandingText}
          </Text>
        </View>
      </View>

      {/* 1. VISUAL DONUT / PIE CHART: Cashflow Distribution */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeader}>Cashflow Breakdown</Text>
          <View style={styles.chartTag}>
            <Text style={styles.chartTagText}>Gave vs Received</Text>
          </View>
        </View>

        {totalTurnover === 0 ? (
          <Text style={styles.emptyNote}>No cashflow activity in this period.</Text>
        ) : (
          <View style={styles.chartWrapper}>
            <View style={styles.donutSvgContainer}>
              <Svg width={160} height={160} viewBox="0 0 160 160">
                <G rotation="-90" origin="80, 80">
                  <SvgCircle
                    cx="80"
                    cy="80"
                    r={RADIUS}
                    stroke="#F1F5F9"
                    strokeWidth={22}
                    fill="none"
                  />
                  {/* You Gave (Red) Slice */}
                  {totalGave > 0 && (
                    <SvgCircle
                      cx="80"
                      cy="80"
                      r={RADIUS}
                      stroke="#EF4444"
                      strokeWidth={22}
                      strokeDasharray={`${gaveStrokeLength} ${CIRCUMFERENCE}`}
                      strokeDashoffset={0}
                      fill="none"
                    />
                  )}
                  {/* You Received (Green) Slice */}
                  {totalGot > 0 && (
                    <SvgCircle
                      cx="80"
                      cy="80"
                      r={RADIUS}
                      stroke="#10B981"
                      strokeWidth={22}
                      strokeDasharray={`${gotStrokeLength} ${CIRCUMFERENCE}`}
                      strokeDashoffset={-gaveStrokeLength}
                      fill="none"
                    />
                  )}
                </G>
                <SvgText
                  x="80"
                  y="72"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#64748B"
                >
                  {netBalance > 0 ? 'YOU GET' : netBalance < 0 ? 'YOU PAY' : 'SETTLED'}
                </SvgText>
                <SvgText
                  x="80"
                  y="92"
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="900"
                  fill={netBalance >= 0 ? '#059669' : '#DC2626'}
                >
                  {formatCurrency(Math.abs(netBalance))}
                </SvgText>
              </Svg>
            </View>

            {/* Donut Legend */}
            <View style={styles.donutLegendContainer}>
              {/* You Gave Row */}
              <View style={styles.legendRow}>
                <View style={styles.legendTop}>
                  <View style={styles.legendNameCol}>
                    <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                    <Text style={styles.legendName}>You Gave (Outflow)</Text>
                  </View>
                  <View style={styles.legendAmountCol}>
                    <Text style={[styles.legendAmount, { color: '#EF4444' }]}>{formatCurrency(totalGave)}</Text>
                    <Text style={styles.legendPct}>{gavePercent}%</Text>
                  </View>
                </View>
                <View style={styles.miniBarTrack}>
                  <View style={[styles.miniBarFill, { width: `${gavePercent}%`, backgroundColor: '#EF4444' }]} />
                </View>
                <Text style={styles.legendSub}>{analytics?.gaveCount || 0} entries</Text>
              </View>

              {/* You Received Row */}
              <View style={styles.legendRow}>
                <View style={styles.legendTop}>
                  <View style={styles.legendNameCol}>
                    <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                    <Text style={styles.legendName}>You Received (Inflow)</Text>
                  </View>
                  <View style={styles.legendAmountCol}>
                    <Text style={[styles.legendAmount, { color: '#10B981' }]}>{formatCurrency(totalGot)}</Text>
                    <Text style={styles.legendPct}>{gotPercent}%</Text>
                  </View>
                </View>
                <View style={styles.miniBarTrack}>
                  <View style={[styles.miniBarFill, { width: `${gotPercent}%`, backgroundColor: '#10B981' }]} />
                </View>
                <Text style={styles.legendSub}>{analytics?.gotCount || 0} entries</Text>
              </View>
            </View>
          </View>
        )}
      </View>

      {/* 2. FINANCIAL HEALTH & VELOCITY METRICS */}
      <View style={styles.statsGrid}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Total Volume</Text>
          <Text style={styles.statValue}>{formatCurrency(totalTurnover)}</Text>
          <Text style={styles.statCount}>{analytics?.transactionCount || 0} transactions</Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Recovery Rate</Text>
          <Text style={[styles.statValue, { color: collectionRate >= 70 ? '#10B981' : collectionRate >= 40 ? '#F59E0B' : '#EF4444' }]}>
            {collectionRate}%
          </Text>
          <View style={styles.rateBarTrack}>
            <View style={[styles.rateBarFill, { width: `${collectionRate}%`, backgroundColor: collectionRate >= 70 ? '#10B981' : '#F59E0B' }]} />
          </View>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Avg Entry</Text>
          <Text style={styles.statValue}>{formatCurrency(analytics?.averageTransaction || 0)}</Text>
          <Text style={styles.statCount}>Ticket size</Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Largest Entry</Text>
          <Text style={styles.statValue}>
            {analytics?.largestTransaction
              ? formatCurrency(analytics.largestTransaction.amount)
              : '—'}
          </Text>
          <Text style={styles.statCount}>
            {analytics?.largestTransaction?.type === 'gave' ? 'You Gave' : analytics?.largestTransaction ? 'You Received' : ''}
          </Text>
        </View>
      </View>

      {/* 3. MONTHLY ACTIVITY TRENDS BAR CHART */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeader}>Monthly Comparison Trends</Text>
          <View style={styles.chartModeRow}>
            <TouchableOpacity
              style={[styles.chartModeBtn, chartMode === 'grouped' && styles.chartModeBtnActive]}
              onPress={() => setChartMode('grouped')}
            >
              <Text style={[styles.chartModeBtnText, chartMode === 'grouped' && styles.chartModeBtnTextActive]}>
                Grouped
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chartModeBtn, chartMode === 'stacked' && styles.chartModeBtnActive]}
              onPress={() => setChartMode('stacked')}
            >
              <Text style={[styles.chartModeBtnText, chartMode === 'stacked' && styles.chartModeBtnTextActive]}>
                Stacked
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {barChartData.length === 0 ? (
          <Text style={styles.emptyNote}>No monthly trend data recorded yet.</Text>
        ) : (
          <AnalyticsBarChart
            data={barChartData}
            series={barSeries}
            mode={chartMode}
            height={240}
            xAxisLabel="Monthly Comparison"
          />
        )}
      </View>

      {/* 4. RECENT TRANSACTION ACTIVITY FEED (Latest Date & Time First) */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeader}>Recent Transactions ({sortedTransactions.length})</Text>
          <View style={styles.chartTag}>
            <Text style={styles.chartTagText}>Newest First</Text>
          </View>
        </View>

        {sortedTransactions.length === 0 ? (
          <Text style={styles.emptyNote}>No transactions logged for this customer.</Text>
        ) : (
          sortedTransactions.slice(0, 5).map((tx) => {
            const isGave = tx.type === 'gave';
            const color = isGave ? '#EF4444' : '#10B981';
            const bg = isGave ? '#FEE2E2' : '#D1FAE5';

            return (
              <View key={tx.id} style={styles.recentTxRow}>
                <View style={styles.recentTxLeft}>
                  <View style={[styles.recentTxBadge, { backgroundColor: bg }]}>
                    <Text style={[styles.recentTxBadgeText, { color }]}>
                      {isGave ? 'You Gave' : 'You Received'}
                    </Text>
                  </View>
                  <Text style={styles.recentTxDate}>{formatDateTime(tx.transactionDate)}</Text>
                  {tx.note ? <Text style={styles.recentTxNote} numberOfLines={1}>{tx.note}</Text> : null}
                </View>
                <Text style={[styles.recentTxAmount, { color }]}>
                  {isGave ? '- ' : '+ '}{formatCurrency(tx.amount)}
                </Text>
              </View>
            );
          })
        )}
      </View>

      {/* 5. EXPORT & ACCOUNTING SECTION */}
      <View style={styles.exportSectionCard}>
        <Text style={styles.exportSectionTitle}>Financial Statements & Accounting Export</Text>
        <Text style={styles.exportSectionSub}>
          Download print-ready statements or export for Excel and Tally Prime / ERP 9.
        </Text>

        <View style={styles.exportButtonsCol}>
          {/* PDF Statement */}
          <TouchableOpacity
            style={styles.pdfButton}
            onPress={handleGeneratePdf}
            disabled={isGeneratingPdf}
            activeOpacity={0.85}
          >
            {isGeneratingPdf ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.pdfButtonText}>📄 Generate PDF Statement</Text>
            )}
          </TouchableOpacity>

          {/* Excel & Tally Row */}
          <View style={styles.exportTwoColRow}>
            <TouchableOpacity
              style={styles.excelExportBtn}
              onPress={handleExportExcel}
              disabled={isExportingExcel}
              activeOpacity={0.85}
            >
              {isExportingExcel ? (
                <ActivityIndicator size="small" color="#059669" />
              ) : (
                <Text style={styles.excelExportBtnText}>📊 Export to Excel (.csv)</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.tallyExportBtn}
              onPress={handleExportTally}
              disabled={isExportingTally}
              activeOpacity={0.85}
            >
              {isExportingTally ? (
                <ActivityIndicator size="small" color="#D97706" />
              ) : (
                <Text style={styles.tallyExportBtnText}>🏛️ Export Tally XML</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  custName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  binBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  binBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterScroll: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroSub: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1.2,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 6,
  },
  heroStatusBadge: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroStatusNote: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  chartTag: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  chartTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  chartModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
  },
  chartModeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  chartModeBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  chartModeBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  chartModeBtnTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  chartWrapper: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  donutSvgContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  donutLegendContainer: {
    width: '100%',
    marginTop: 12,
    gap: 10,
  },
  legendRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  legendTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  legendNameCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  legendAmountCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendAmount: {
    fontSize: 13,
    fontWeight: '800',
  },
  legendPct: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  miniBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  miniBarFill: {
    height: 6,
    borderRadius: 3,
  },
  legendSub: {
    fontSize: 10.5,
    color: '#94A3B8',
    marginTop: 4,
  },
  rateBarTrack: {
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 2.5,
    overflow: 'hidden',
    marginTop: 6,
  },
  rateBarFill: {
    height: 5,
    borderRadius: 2.5,
  },
  monthCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 10,
  },
  monthCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  monthNetChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  monthNetText: {
    fontSize: 11,
    fontWeight: '800',
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trendLabel: {
    width: 36,
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  trendAmount: {
    minWidth: 72,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '800',
  },
  recentTxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  recentTxLeft: {
    flex: 1,
    marginRight: 10,
  },
  recentTxBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    alignSelf: 'flex-start',
    marginBottom: 3,
  },
  recentTxBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  recentTxDate: {
    fontSize: 11,
    color: '#64748B',
  },
  recentTxNote: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 1,
  },
  recentTxAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  statCount: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 14,
  },
  emptyNote: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 12,
  },
  monthRow: {
    marginBottom: 12,
  },
  monthLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  barCol: {
    gap: 6,
  },
  barTrack: {
    flex: 1,
    height: 12,
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFillGave: {
    height: '100%',
    backgroundColor: '#EF4444',
    borderRadius: 6,
  },
  barFillGot: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 6,
  },
  pdfButton: {
    height: 48,
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  pdfButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  exportSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  exportSectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  exportSectionSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  exportButtonsCol: {
    gap: 10,
  },
  exportTwoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  excelExportBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  excelExportBtnText: {
    color: '#059669',
    fontSize: 12.5,
    fontWeight: '800',
  },
  tallyExportBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tallyExportBtnText: {
    color: '#D97706',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
