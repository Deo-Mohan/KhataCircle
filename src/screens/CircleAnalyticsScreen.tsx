/**
 * KhataCircle — Circle Analytics Dashboard & PDF Report Screen
 * Features:
 * 1. Hero Total Spending & quick metrics
 * 2. Member contributions (who paid what percentage)
 * 3. Member share vs paid standing (difference & should pay/receive)
 * 4. Category distribution breakdown
 * 5. Settlement overview instructions
 * 6. PDF Statement generation & Native Share
 * 7. Recycle Bin shortcut
 */

import React, { useState, useEffect, useCallback } from 'react';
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
import { PastelBackdrop } from '../components/PastelBackdrop';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Group, GroupExpense, GroupMember, ExpenseCycle, ExpenseParticipant } from '../types/index';
import { CircleAnalyticsSummary, CircleAnalyticsPeriod } from '../services/CircleAnalyticsEngine';
import { ReportService } from '../services/ReportService';
import { ExportService } from '../services/ExportService';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { AnalyticsBarChart, BarChartDataPoint, BarChartSeries } from '../components/AnalyticsBarChart';
import { EmptyGraphIllustration } from '../components/EmptyGraphIllustration';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { WhatsAppLogoIcon, TelegramLogoIcon, ShareNetworkIcon } from '../components/svg/LedgerIcons';
import { ShareCircleStatementModal } from '../components/ShareCircleStatementModal';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { PaymentModeBreakdownCard } from '../components/PaymentModeBreakdownCard';

const CHART_PALETTE = [
  '#4F46E5', // Indigo
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#F97316', // Orange
  '#3B82F6', // Blue
];

const CATEGORY_MAP: Record<string, { label: string; icon: string; color: string }> = {
  food: { label: 'Food & Dining', icon: '🍕', color: '#F97316' },
  trip: { label: 'Trip & Travel', icon: '✈️', color: '#06B6D4' },
  travel: { label: 'Travel', icon: '✈️', color: '#06B6D4' },
  stay: { label: 'Rent & Stay', icon: '🏠', color: '#8B5CF6' },
  flatmates: { label: 'Flat & Living', icon: '🏡', color: '#6366F1' },
  office: { label: 'Office & Work', icon: '💼', color: '#3B82F6' },
  shopping: { label: 'Groceries & Shopping', icon: '🛍️', color: '#EC4899' },
  family: { label: 'Family', icon: '👨‍👩‍👦', color: '#10B981' },
  other: { label: 'Other', icon: '✨', color: '#64748B' },
};

type RouteProps = RouteProp<RootStackParamList, 'CircleAnalytics'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const CircleAnalyticsScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { groupId } = route.params;
  const { app, profile, colors, isDarkMode, themeMode, language } = useApp();

  const [group, setGroup] = useState<Group | null>(null);
  const [cycle, setCycle] = useState<ExpenseCycle | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [analytics, setAnalytics] = useState<CircleAnalyticsSummary | null>(null);
  const [expenses, setExpenses] = useState<GroupExpense[]>([]);
  const [participants, setParticipants] = useState<ExpenseParticipant[]>([]);
  const [period, setPeriod] = useState<CircleAnalyticsPeriod>('current_cycle');
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isExportingTally, setIsExportingTally] = useState<boolean>(false);

  const categoryBarData: BarChartDataPoint[] = React.useMemo(() => {
    if (!analytics?.categoryDistribution) return [];
    return analytics.categoryDistribution.map((c) => ({
      monthLabel: c.category.length > 5 ? `${c.category.slice(0, 4)}..` : c.category,
      values: {
        spending: c.amount,
      },
    }));
  }, [analytics?.categoryDistribution]);

  const categoryBarSeries: BarChartSeries[] = [
    { key: 'spending', label: 'Category Spending', color: '#4F46E5' },
  ];

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [grp, stats, mems] = await Promise.all([
        app.groupRepo.getGroupById(groupId),
        app.circleAnalyticsEngine.getCircleAnalytics(groupId, period),
        app.groupRepo.getMembers(groupId),
      ]);
      setGroup(grp);
      setAnalytics(stats);
      setMembers(mems);

      if (grp) {
        const activeCycle = await app.groupRepo.getActiveCycle(grp.id);
        setCycle(activeCycle);
        let scopedExpenses: GroupExpense[] = [];
        if (period === 'all_cycles') {
          const allCycles = await app.groupRepo.getGroupCycles(grp.id);
          for (const cyc of allCycles) {
            const cycExps = await app.expenseRepo.getExpensesByCycle(cyc.id);
            scopedExpenses.push(...cycExps);
          }
        } else if (activeCycle) {
          scopedExpenses = await app.expenseRepo.getExpensesByCycle(activeCycle.id);
        }
        setExpenses(scopedExpenses);

        const scopedParticipants = await app.expenseRepo.getParticipantsForExpenses(
          scopedExpenses.map((e) => e.id)
        );
        setParticipants(scopedParticipants);
      }
    } catch (err) {
      console.warn('Failed to load circle analytics:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId, period]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGeneratePdf = async () => {
    if (!group || !analytics) return;
    if (analytics.expenseCount === 0) {
      Alert.alert('No Data', 'Add expenses to this Circle before generating a report.');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const periodLabel = period === 'current_cycle' ? 'Active Cycle' : 'All Cycles';
      const uri = await ReportService.generateCirclePdfReport({
        circleTitle: group.title,
        periodLabel,
        analytics,
        expenses,
        members,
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
    if (!group || !cycle || expenses.length === 0) {
      Alert.alert('No Data', 'No cycle expenses to export.');
      return;
    }
    setIsExportingExcel(true);
    try {
      const csv = ExportService.exportGroupExpensesToCsv(group, cycle, expenses, members);
      const cleanTitle = group.title.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Cycle_${cleanTitle}_${cycle.cycleTitle.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
      await ExportService.downloadOrShareFile({
        content: csv,
        filename,
        mimeType: 'text/csv',
        dialogTitle: `Export ${group.title} Expenses to Excel`,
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
    if (!group || !cycle || expenses.length === 0) {
      Alert.alert('No Data', 'No cycle expenses to export.');
      return;
    }
    setIsExportingTally(true);
    try {
      const xml = ExportService.exportGroupExpensesToTallyXml(group, cycle, expenses, members);
      const cleanTitle = group.title.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Tally_Cycle_${cleanTitle}.xml`;
      await ExportService.downloadOrShareFile({
        content: xml,
        filename,
        mimeType: 'application/xml',
        dialogTitle: `Export ${group.title} to Tally XML`,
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

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: 16 }}>
        <LoadingSkeleton count={5} themeMode={themeMode} />
      </View>
    );
  }

  // Calculate Donut Chart slices (r = 52, circumference = 2 * PI * 52 ≈ 326.726)
  const RADIUS = 52;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  let accumulatedShare = 0;
  const donutSlices = (analytics?.memberContributions || [])
    .filter((m) => m.totalPaid > 0)
    .map((m, idx) => {
      const slicePct = m.percentage || 0;
      const strokeDasharray = `${(slicePct / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`;
      const strokeDashoffset = -((accumulatedShare / 100) * CIRCUMFERENCE);
      accumulatedShare += slicePct;
      return {
        ...m,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        strokeDasharray,
        strokeDashoffset,
      };
    });

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
    >
      {/* Header Bar */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.groupTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            {group?.title || 'Circle'}
          </Text>
          <HandDrawnUnderline width={120} height={7} style={{ marginTop: 2, marginBottom: 4 }} />
          <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
            Spending Analytics & Visual Breakdown
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.binBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
          onPress={() => navigation.navigate('CircleRecycleBin', { groupId })}
        >
          <Text style={[styles.binBtnText, { color: colors.inkPrimary }]}>🗑️ Bin</Text>
        </TouchableOpacity>
      </View>

      {/* Period Filter */}
      <View style={styles.periodRow}>
        <TouchableOpacity
          style={[
            styles.periodPill,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            period === 'current_cycle' && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
          ]}
          onPress={() => setPeriod('current_cycle')}
        >
          <Text
            style={[
              styles.periodPillText,
              { color: colors.inkSecondary },
              period === 'current_cycle' && styles.periodPillTextActive,
            ]}
          >
            Current Cycle
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.periodPill,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            period === 'all_cycles' && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
          ]}
          onPress={() => setPeriod('all_cycles')}
        >
          <Text
            style={[
              styles.periodPillText,
              { color: colors.inkSecondary },
              period === 'all_cycles' && styles.periodPillTextActive,
            ]}
          >
            All Cycles
          </Text>
        </TouchableOpacity>
      </View>

      {/* Hero Total Spending Card */}
      <View style={[styles.heroCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <DecorativeCorner variant="brand" size={100} opacity={0.25} position="top-right" />
        <Text style={[styles.heroSub, { color: colors.inkTertiary }]}>TOTAL GROUP SPENDING</Text>
        <AnimatedNumber
          value={analytics?.totalSpending || 0}
          formatter={formatCurrency}
          triggerKey={period}
          style={[styles.heroAmount, { color: colors.brandPrimary }]}
        />
        <View style={styles.heroBadgeRow}>
          <Text style={[styles.heroBadge, { color: colors.inkSecondary }]}>
            {analytics?.expenseCount || 0} expenses logged
          </Text>
          <Text style={[styles.heroBadge, { color: colors.inkSecondary }]}>
            • {analytics?.memberCount || 0} members
          </Text>
        </View>
      </View>

      {/* Quick Metrics Grid */}
      <View style={styles.metricsGrid}>
        <View style={[styles.metricCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>Average Expense</Text>
          <Text style={[styles.metricVal, { color: colors.inkPrimary }]}>
            {formatCurrency(analytics?.averageExpense || 0)}
          </Text>
        </View>
        <View style={[styles.metricCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>Largest Expense</Text>
          <Text style={[styles.metricVal, { color: colors.inkPrimary }]}>
            {analytics?.largestExpense ? formatCurrency(analytics.largestExpense.amount) : formatCurrency(0)}
          </Text>
          {(() => {
            const largestMeta = extractTransactionMetaFromNote(analytics?.largestExpense?.description);
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                {largestMeta.paymentApp ? <PaymentAppIcon id={largestMeta.paymentApp} size={14} /> : null}
                <Text style={[styles.metricSub, { color: colors.inkSecondary, marginTop: 0, flex: 1 }]} numberOfLines={1}>
                  {largestMeta.cleanText || analytics?.largestExpense?.description || 'No expenses yet'}
                </Text>
              </View>
            );
          })()}
        </View>
      </View>

      {/* 1. VISUAL DONUT / PIE CHART: Member Contributions */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Contribution Share</Text>
          <View style={[styles.chartTag, { backgroundColor: colors.brandTint }]}>
            <Text style={[styles.chartTagText, { color: colors.brandPrimary }]}>Who Paid What</Text>
          </View>
        </View>

        {donutSlices.length === 0 ? (
          <View style={styles.emptyGraphWrap}>
            <EmptyGraphIllustration size={84} />
            <Text style={[styles.emptyNote, { color: colors.inkSecondary }]}>
              No member spending recorded yet.
            </Text>
          </View>
        ) : (
          <View style={styles.chartWrapper}>
            {/* SVG Donut Centerpiece */}
            <View style={styles.donutSvgContainer}>
              <Svg width={160} height={160} viewBox="0 0 160 160">
                <G transform="rotate(-90 80 80)">
                  {/* Background Track */}
                  <SvgCircle
                    cx="80"
                    cy="80"
                    r={RADIUS}
                    stroke={colors.surface2}
                    strokeWidth={22}
                    fill="none"
                  />
                  {donutSlices.map((slice, i) => (
                    <SvgCircle
                      key={`slice_${slice.profileId || i}`}
                      cx="80"
                      cy="80"
                      r={RADIUS}
                      stroke={slice.color}
                      strokeWidth={22}
                      strokeDasharray={slice.strokeDasharray}
                      strokeDashoffset={slice.strokeDashoffset}
                      fill="none"
                    />
                  ))}
                </G>
                {/* Donut Center Metrics */}
                <SvgText
                  x="80"
                  y="72"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill={colors.inkTertiary}
                >
                  WHO PAID
                </SvgText>
                <SvgText
                  x="80"
                  y="92"
                  textAnchor="middle"
                  fontSize="13.5"
                  fontWeight="900"
                  fill={colors.inkPrimary}
                >
                  {formatCurrency(analytics?.totalSpending || 0)}
                </SvgText>
              </Svg>
            </View>

            {/* Donut Legend & Proportional Sliders */}
            <View style={styles.donutLegendContainer}>
              {analytics?.memberContributions.map((m, idx) => {
                const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                return (
                  <View
                    key={m.profileId ? `contrib_${m.profileId}` : `contrib_idx_${idx}`}
                    style={[styles.legendRow, { backgroundColor: colors.surface2 }]}
                  >
                    <View style={styles.legendTop}>
                      <View style={styles.legendNameCol}>
                        <View style={[styles.legendDot, { backgroundColor: color }]} />
                        <Text style={[styles.legendName, { color: colors.inkPrimary }]} numberOfLines={1}>
                          {m.displayName}
                        </Text>
                      </View>
                      <View style={styles.legendAmountCol}>
                        <Text style={[styles.legendAmount, { color: colors.inkPrimary }]}>{formatCurrency(m.totalPaid)}</Text>
                        <Text style={[styles.legendPct, { color: colors.inkTertiary }]}>{m.percentage}%</Text>
                      </View>
                    </View>
                    {/* Share Bar */}
                    <View style={[styles.miniBarTrack, { backgroundColor: colors.borderSubtle }]}>
                      <View
                        style={[
                          styles.miniBarFill,
                          {
                            width: `${Math.max(m.percentage, m.totalPaid > 0 ? 3 : 0)}%`,
                            backgroundColor: color,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {/* 2. VISUAL BAR CHART: Category Spending Breakdown */}
      {analytics && analytics.categoryDistribution.length > 0 && (
        <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Category Spending Breakdown</Text>
            <View style={[styles.chartTag, { backgroundColor: colors.brandTint }]}>
              <Text style={[styles.chartTagText, { color: colors.brandPrimary }]}>Expense Types</Text>
            </View>
          </View>

          {categoryBarData.length > 0 && (
            <AnalyticsBarChart
              data={categoryBarData}
              series={categoryBarSeries}
              mode="grouped"
              height={220}
              xAxisLabel="Categories"
            />
          )}

          <View style={styles.categoryChartContainer}>
            {analytics.categoryDistribution.map((c, idx) => {
              const catKey = (c.category || 'other').toLowerCase();
              const meta = CATEGORY_MAP[catKey] || { label: c.category, icon: '🏷️', color: CHART_PALETTE[idx % CHART_PALETTE.length] };
              return (
                <View
                  key={`cat_${c.category}_${idx}`}
                  style={[styles.catBarItem, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                >
                  <View style={styles.catBarHeader}>
                    <View style={styles.catNameRow}>
                      <Text style={styles.catIcon}>{meta.icon}</Text>
                      <Text style={[styles.catLabel, { color: colors.inkPrimary }]}>{meta.label}</Text>
                    </View>
                    <View style={styles.catValueRow}>
                      <Text style={[styles.catAmountText, { color: colors.inkPrimary }]}>
                        {formatCurrency(c.amount)}
                      </Text>
                      <Text style={[styles.catPctText, { color: colors.inkSecondary }]}>{c.percentage}%</Text>
                    </View>
                  </View>
                  {/* Visual Bar Meter */}
                  <View style={[styles.catBarTrack, { backgroundColor: colors.surface1 }]}>
                    <View
                      style={[
                        styles.catBarFill,
                        {
                          width: `${Math.max(c.percentage, 3)}%`,
                          backgroundColor: meta.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* 2B. PAYMENT MODE BREAKDOWN */}
      <PaymentModeBreakdownCard
        entries={expenses.map((e) => ({ rawText: e.description, amount: e.totalAmount }))}
      />

      {/* 3. VISUAL DEBT STANDING: Member Share vs Total Paid */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Net Standing (Paid vs Fair Share)</Text>
          <View style={[styles.chartTag, { backgroundColor: colors.brandTint }]}>
            <Text style={[styles.chartTagText, { color: colors.brandPrimary }]}>
              {language === 'hinglish' || language === 'en_hinglish' ? 'Hisaab Barabar' : 'Balanced'}
            </Text>
          </View>
        </View>

        {analytics?.memberSharesVsPaid.map((s, idx) => {
          const isRecv = s.status === 'receive';
          const isPay = s.status === 'pay';
          const color = isRecv ? colors.assetPrimary : isPay ? colors.liabilityPrimary : colors.inkTertiary;
          const statusText = isRecv
            ? `Gets ${formatCurrency(s.netStanding)}`
            : isPay
            ? `Owes ${formatCurrency(Math.abs(s.netStanding))}`
            : 'Settled Up';
          const arrowIcon = isRecv ? '↗' : isPay ? '↘' : '✓';

          return (
            <View
              key={s.profileId ? `standing_${s.profileId}` : `standing_idx_${idx}`}
              style={[styles.standingCard, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
            >
              <View style={styles.standingHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.memberName, { color: colors.inkPrimary }]}>{s.displayName}</Text>
                  <Text style={[styles.shareSub, { color: colors.inkSecondary }]}>
                    Paid: <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>{formatCurrency(s.totalPaid)}</Text> • Fair Share: <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>{formatCurrency(s.actualShare)}</Text>
                  </Text>
                </View>
                <View
                  style={[
                    styles.standingChip,
                    { backgroundColor: isRecv ? colors.assetBg : isPay ? colors.liabilityBg : colors.surface1 },
                  ]}
                >
                  <Text style={[styles.standingChipText, { color }]}>
                    {arrowIcon} {statusText}
                  </Text>
                </View>
              </View>

              {/* Progress comparison */}
              <View style={[styles.standingMeterTrack, { backgroundColor: colors.surface1 }]}>
                <View
                  style={[
                    styles.standingMeterFill,
                    {
                      width: `${Math.min(
                        100,
                        s.actualShare > 0 ? Math.round((s.totalPaid / s.actualShare) * 100) : s.totalPaid > 0 ? 100 : 0
                      )}%`,
                      backgroundColor: color,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>

      {/* Optimized Settlement Instructions */}
      {analytics && analytics.settlementOverview.instructions.length > 0 && (
        <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Optimized Settlement Plan</Text>
          {analytics.settlementOverview.instructions.map((ins, idx) => (
            <View
              key={`ins_${ins.fromProfileId}_${ins.toProfileId}_${idx}`}
              style={[styles.settleRow, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
            >
              <Text style={[styles.settleText, { color: colors.inkSecondary }]}>
                <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>
                  {ins.fromDisplayName || ins.fromProfileId}
                </Text>{' '}
                pays{' '}
                <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>
                  {ins.toDisplayName || ins.toProfileId}
                </Text>
              </Text>
              <Text style={[styles.settleAmount, { color: colors.brandPrimary }]}>
                {formatCurrency(ins.amountRupees)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Export & Sharing Suite */}
      <View style={[styles.exportCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.exportTitle, { color: colors.inkPrimary }]}>
          Cycle Statement, Sharing &amp; Accounting Export
        </Text>
        <Text style={[styles.exportSub, { color: colors.inkSecondary }]}>
          Share filtered statements (All, Month, Custom Date) via WhatsApp / Telegram or export for Excel and Tally.
        </Text>

        <View style={styles.exportBtnCol}>
          <TouchableOpacity
            style={[
              styles.shareStatementBtn,
              { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary },
            ]}
            onPress={() => setShowShareModal(true)}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ShareNetworkIcon size={18} color={colors.assetPrimary} />
              <Text style={[styles.shareStatementBtnText, { color: colors.assetPrimary }]}>Share</Text>
              <WhatsAppLogoIcon size={19} />
              <TelegramLogoIcon size={19} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pdfBtn, { backgroundColor: colors.brandPrimary }]}
            onPress={handleGeneratePdf}
            disabled={isGeneratingPdf}
            activeOpacity={0.85}
          >
            {isGeneratingPdf ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.pdfBtnText}>📄 PDF Report</Text>
            )}
          </TouchableOpacity>

          <View style={styles.exportTwoColRow}>
            <TouchableOpacity
              style={[
                styles.excelBtn,
                { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary },
              ]}
              onPress={handleExportExcel}
              disabled={isExportingExcel}
              activeOpacity={0.85}
            >
              {isExportingExcel ? (
                <ActivityIndicator size="small" color={colors.assetPrimary} />
              ) : (
                <Text style={[styles.excelBtnText, { color: colors.assetPrimary }]}>📊 Excel (.csv)</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tallyBtn,
                {
                  backgroundColor: isDarkMode ? '#2B2111' : '#FFFBEB',
                  borderColor: isDarkMode ? '#D97706' : '#FDE68A',
                },
              ]}
              onPress={handleExportTally}
              disabled={isExportingTally}
              activeOpacity={0.85}
            >
              {isExportingTally ? (
                <ActivityIndicator size="small" color={isDarkMode ? '#FBBF24' : '#D97706'} />
              ) : (
                <Text style={[styles.tallyBtnText, { color: isDarkMode ? '#FBBF24' : '#B45309' }]}>
                  🏛️ Tally (.xml)
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {group && (
        <ShareCircleStatementModal
          visible={showShareModal}
          group={group}
          cycle={cycle}
          expenses={expenses}
          members={members}
          participants={participants}
          settlementEngine={profile?.settlementEngine || 'classic'}
          ownerName={profile?.displayName}
          showFormatSelector={true}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </ScrollView>
    </View>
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
  groupTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSub: {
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
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  periodPill: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  periodPillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  periodPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  periodPillTextActive: {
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
    color: '#4F46E5',
    marginTop: 6,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  heroBadge: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  metricSub: {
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
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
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
    flex: 1,
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendName: {
    fontSize: 13.5,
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
    color: '#0F172A',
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
  categoryChartContainer: {
    gap: 12,
  },
  catBarItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  catBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  catNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catIcon: {
    fontSize: 14,
  },
  catLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  catValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catAmountText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  catPctText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  catBarTrack: {
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  catBarFill: {
    height: 7,
    borderRadius: 3.5,
  },
  standingCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 10,
  },
  standingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  standingChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  standingChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  standingMeterTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  standingMeterFill: {
    height: 5,
    borderRadius: 2.5,
  },
  emptyGraphWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  emptyNote: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 12,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  memberPercent: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  memberPaidVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  standingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  shareSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  standingVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  settleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    marginBottom: 8,
  },
  settleText: {
    fontSize: 13,
    color: '#334155',
  },
  settleAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: '#4F46E5',
  },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  catAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  pdfBtn: {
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
  shareStatementBtn: {
    height: 46,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  shareStatementBtnText: {
    color: '#15803D',
    fontSize: 12.5,
    fontWeight: '800',
  },
  pdfBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  exportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  exportTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  exportSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  exportBtnCol: {
    gap: 10,
  },
  exportTwoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  excelBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  excelBtnText: {
    color: '#059669',
    fontSize: 12.5,
    fontWeight: '800',
  },
  tallyBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tallyBtnText: {
    color: '#D97706',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
