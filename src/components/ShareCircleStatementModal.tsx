/**
 * KhataCircle — Share & Export Circle / Group Statement Modal
 * Scope options:
 * 1. All Expenses
 * 2. Specific Month
 * 3. Custom Date Range
 * Formats: PDF Statement, Excel (.csv), Tally (.xml)
 * Channels: WhatsApp (official SVG), Telegram (official SVG), System Share / Web Print
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { Group, ExpenseCycle, GroupExpense, GroupMember, ExpenseParticipant, SettlementEngineMode } from '../types/index';
import { CalendarPicker } from './CalendarPicker';
import {
  CircleStatementFilterMode,
  CircleStatementFilterState,
  filterCircleExpenses,
  formatCirclePeriodLabel,
  computeCircleAnalyticsFromExpenses,
} from '../utils/transactionFilter';
import { ReportService } from '../services/ReportService';
import { ExportService } from '../services/ExportService';
import { formatCurrency } from '../utils/money';
import { WhatsAppLogoIcon, TelegramLogoIcon, ShareNetworkIcon } from './svg/LedgerIcons';
import { useApp } from '../context/AppContext';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';
import { PastelBackdrop } from './PastelBackdrop';

export type CircleExportFormat = 'pdf' | 'csv' | 'xml';

interface ShareCircleStatementModalProps {
  visible: boolean;
  group: Group;
  cycle?: ExpenseCycle | null;
  expenses: GroupExpense[];
  members: GroupMember[];
  participants: ExpenseParticipant[];
  settlementEngine?: SettlementEngineMode;
  ownerName?: string;
  initialFilter?: CircleStatementFilterState;
  showFormatSelector?: boolean;
  onClose: () => void;
}

export const ShareCircleStatementModal: React.FC<ShareCircleStatementModalProps> = ({
  visible,
  group,
  cycle,
  expenses,
  members,
  participants,
  settlementEngine = 'classic',
  ownerName,
  initialFilter,
  showFormatSelector = true,
  onClose,
}) => {
  const { colors, isDarkMode, themeMode } = useApp();
  const [selectedMode, setSelectedMode] = useState<CircleStatementFilterMode>(
    initialFilter?.mode || 'all'
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialFilter?.selectedMonth || new Date().toISOString().slice(0, 7)
  );
  const [startDate, setStartDate] = useState<string>(
    initialFilter?.startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] ||
      ''
  );
  const [endDate, setEndDate] = useState<string>(
    initialFilter?.endDate || new Date().toISOString().split('T')[0] || ''
  );
  const [fileFormat, setFileFormat] = useState<CircleExportFormat>('pdf');

  const [showStartCalendar, setShowStartCalendar] = useState(false);
  const [showEndCalendar, setShowEndCalendar] = useState(false);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    for (const exp of expenses) {
      if (exp.expenseDate && exp.expenseDate.length >= 7) {
        monthsSet.add(exp.expenseDate.slice(0, 7));
      }
    }
    return Array.from(monthsSet).sort().reverse();
  }, [expenses]);

  const activeFilter: CircleStatementFilterState = useMemo(
    () => ({
      mode: selectedMode,
      selectedMonth: selectedMode === 'month' ? selectedMonth : undefined,
      startDate: selectedMode === 'date_range' ? startDate : undefined,
      endDate: selectedMode === 'date_range' ? endDate : undefined,
    }),
    [selectedMode, selectedMonth, startDate, endDate]
  );

  const filteredExpenses = useMemo(
    () => filterCircleExpenses(expenses, activeFilter),
    [expenses, activeFilter]
  );

  const periodAnalytics = useMemo(
    () =>
      computeCircleAnalyticsFromExpenses({
        groupId: group.id,
        cycleId: cycle?.id,
        expenses: filteredExpenses,
        members,
        participants,
        settlementEngine,
      }),
    [group.id, cycle?.id, filteredExpenses, members, participants, settlementEngine]
  );

  const periodLabel = useMemo(
    () => formatCirclePeriodLabel(activeFilter, cycle?.cycleTitle || 'Active Cycle'),
    [activeFilter, cycle?.cycleTitle]
  );

  const formatMonthLabel = (yyyyMm: string) => {
    const [y, m] = (yyyyMm || '').split('-');
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(m || '1', 10) - 1;
    return `${names[idx] || m} ${y}`;
  };

  const openMessagingSummary = async (channel: 'whatsapp' | 'telegram') => {
    const summaryText = ReportService.buildCircleShareSummaryText({
      circleTitle: group.title,
      periodLabel,
      analytics: periodAnalytics,
    });
    const encoded = encodeURIComponent(summaryText);

    if (channel === 'whatsapp') {
      const appUrl = `whatsapp://send?text=${encoded}`;
      const webUrl = `https://wa.me/?text=${encoded}`;
      try {
        const canOpen = await Linking.canOpenURL(appUrl);
        await Linking.openURL(canOpen ? appUrl : webUrl);
      } catch {
        await Linking.openURL(webUrl);
      }
    } else {
      const tgAppUrl = `tg://msg?text=${encoded}`;
      const tgWebUrl = `https://t.me/share/url?url=${encodeURIComponent('https://khatacircle.app')}&text=${encoded}`;
      try {
        const canOpen = await Linking.canOpenURL(tgAppUrl);
        await Linking.openURL(canOpen ? tgAppUrl : tgWebUrl);
      } catch {
        await Linking.openURL(tgWebUrl);
      }
    }
  };

  const executeExport = async (targetChannel: 'system' | 'whatsapp' | 'telegram') => {
    if (filteredExpenses.length === 0) {
      Alert.alert('No Expenses', 'No expenses found for the selected filter period.');
      return;
    }

    setIsProcessing(targetChannel);
    try {
      const cleanTitle = group.title.replace(/[^a-zA-Z0-9]/g, '_') || 'Circle';
      const dateTag = new Date().toISOString().slice(0, 10);
      const fallbackCycle: ExpenseCycle = cycle || {
        id: 'cycle',
        groupId: group.id,
        cycleNumber: 1,
        cycleTitle: periodLabel,
        startDate: new Date().toISOString(),
        status: 'active',
        totalSpending: periodAnalytics.totalSpending,
        syncStatus: 'synced',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (fileFormat === 'pdf') {
        const uri = await ReportService.generateCirclePdfReport({
          circleTitle: group.title,
          periodLabel,
          analytics: periodAnalytics,
          expenses: filteredExpenses,
          members,
        });

        if (Platform.OS !== 'web') {
          const dialogTitle =
            targetChannel === 'whatsapp'
              ? `Send ${group.title} PDF to WhatsApp`
              : targetChannel === 'telegram'
              ? `Send ${group.title} PDF to Telegram`
              : `Share ${group.title} Statement PDF`;
          await ReportService.sharePdf(uri, dialogTitle);
        } else if (targetChannel === 'whatsapp' || targetChannel === 'telegram') {
          await openMessagingSummary(targetChannel);
        }
      } else if (fileFormat === 'csv') {
        const csv = ExportService.exportGroupExpensesToCsv(group, fallbackCycle, filteredExpenses, members);
        await ExportService.downloadOrShareFile({
          content: csv,
          filename: `Circle_${cleanTitle}_${dateTag}.csv`,
          mimeType: 'text/csv',
          dialogTitle: `Share ${group.title} Expenses (.csv)`,
        });
      } else {
        const xml = ExportService.exportGroupExpensesToTallyXml(
          group,
          fallbackCycle,
          filteredExpenses,
          members,
          ownerName || 'KhataCircle'
        );
        await ExportService.downloadOrShareFile({
          content: xml,
          filename: `Tally_${cleanTitle}_${dateTag}.xml`,
          mimeType: 'application/xml',
          dialogTitle: `Share ${group.title} Tally XML (.xml)`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate and share statement';
      Alert.alert('Share Error', msg);
    } finally {
      setIsProcessing(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface1,
              borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
              borderWidth: 1,
              overflow: 'hidden',
            },
          ]}
        >
          <PastelBackdrop />
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: colors.inkPrimary }]} numberOfLines={1}>Share {group.title} Statement</Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]} numberOfLines={1}>
                Choose period &amp; share organized circle report
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surface2 }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.closeBtnText, { color: colors.inkSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={[styles.sectionLabel, { color: colors.inkTertiary }]}>1. SELECT PERIOD</Text>
            <View style={styles.modeGrid}>
              {[
                { key: 'all', label: '📋 All Expenses' },
                { key: 'month', label: '🗓️ Specific Month' },
                { key: 'date_range', label: '📆 Custom Date' },
              ].map((opt) => {
                const isSelected = selectedMode === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.modePill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      isSelected && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                    ]}
                    onPress={() => setSelectedMode(opt.key as CircleStatementFilterMode)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        { color: colors.inkPrimary },
                        isSelected && { color: colors.brandPrimary, fontWeight: '700' },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectedMode === 'month' && (
              <View style={[styles.subConfigBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>Choose Month:</Text>
                <View style={styles.monthChipsGrid}>
                  {availableMonths.map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.monthChip,
                        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                        selectedMonth === m && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                      ]}
                      onPress={() => setSelectedMonth(m)}
                    >
                      <Text
                        style={[
                          styles.monthChipText,
                          { color: colors.inkPrimary },
                          selectedMonth === m && styles.monthChipTextActive,
                        ]}
                      >
                        {formatMonthLabel(m)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {selectedMode === 'date_range' && (
              <View style={[styles.subConfigBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                <View style={styles.rangeRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>From Date:</Text>
                    <TouchableOpacity
                      style={[styles.dateBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
                      onPress={() => setShowStartCalendar(true)}
                    >
                      <Text style={[styles.dateBtnText, { color: colors.inkPrimary }]}>📅 {startDate}</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.subConfigLabel, { color: colors.inkSecondary }]}>To Date:</Text>
                    <TouchableOpacity
                      style={[styles.dateBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
                      onPress={() => setShowEndCalendar(true)}
                    >
                      <Text style={[styles.dateBtnText, { color: colors.inkPrimary }]}>📅 {endDate}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {showFormatSelector && (
              <>
                <Text style={[styles.sectionLabel, { color: colors.inkTertiary, marginTop: 8 }]}>2. EXPORT FORMAT</Text>
                <View style={styles.formatRow}>
                  {([
                    { key: 'pdf', label: '📄 PDF' },
                    { key: 'csv', label: '📊 Excel (CSV)' },
                    { key: 'xml', label: '🏛️ Tally XML' },
                  ] as Array<{ key: CircleExportFormat; label: string }>).map((fmt) => {
                    const active = fileFormat === fmt.key;
                    return (
                      <TouchableOpacity
                        key={fmt.key}
                        style={[
                          styles.formatPill,
                          { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                          active && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                        ]}
                        onPress={() => setFileFormat(fmt.key)}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.formatPillText,
                            { color: colors.inkPrimary },
                            active && { color: colors.brandPrimary, fontWeight: '700' },
                          ]}
                        >
                          {fmt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            <View style={[styles.previewBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.previewPeriod, { color: colors.brandPrimary }]}>{periodLabel}</Text>
              <Text style={[styles.previewStats, { color: colors.inkSecondary }]}>
                {filteredExpenses.length} {filteredExpenses.length === 1 ? 'expense' : 'expenses'} • Total:{' '}
                <Text style={{ fontWeight: '800', color: colors.brandPrimary }}>
                  {formatCurrency(periodAnalytics.totalSpending)}
                </Text>
              </Text>
            </View>
          </ScrollView>

          <View style={[styles.actionsFooter, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.messagingRow}>
              <TouchableOpacity
                style={[
                  styles.whatsappBtn,
                  isDarkMode && { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary },
                ]}
                onPress={() => void executeExport('whatsapp')}
                disabled={isProcessing !== null}
                activeOpacity={0.85}
              >
                {isProcessing === 'whatsapp' ? (
                  <ActivityIndicator size="small" color={colors.assetPrimary} />
                ) : (
                  <View style={styles.brandBtnInner}>
                    <WhatsAppLogoIcon size={20} />
                    <Text style={[styles.whatsappBtnText, isDarkMode && { color: colors.assetPrimary }]}>WhatsApp</Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.telegramBtn,
                  isDarkMode && { backgroundColor: '#13273D', borderColor: '#0284C7' },
                ]}
                onPress={() => void executeExport('telegram')}
                disabled={isProcessing !== null}
                activeOpacity={0.85}
              >
                {isProcessing === 'telegram' ? (
                  <ActivityIndicator size="small" color="#38BDF8" />
                ) : (
                  <View style={styles.brandBtnInner}>
                    <TelegramLogoIcon size={20} />
                    <Text style={[styles.telegramBtnText, isDarkMode && { color: '#38BDF8' }]}>Telegram</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.primaryShareBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={() => void executeExport('system')}
              disabled={isProcessing !== null}
              activeOpacity={0.85}
            >
              {isProcessing === 'system' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <View style={styles.brandBtnInner}>
                  <ShareNetworkIcon size={17} color="#FFFFFF" />
                  <Text style={styles.primaryShareText}>
                    {fileFormat === 'pdf'
                      ? Platform.OS === 'web'
                        ? 'Save PDF'
                        : 'Share PDF'
                      : fileFormat === 'csv'
                      ? 'Export CSV'
                      : 'Export XML'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {showStartCalendar && (
        <Modal visible={showStartCalendar} transparent animationType="fade" onRequestClose={() => setShowStartCalendar(false)}>
          <View style={styles.calOverlay}>
            <CalendarPicker
              selectedDate={startDate ? new Date(startDate) : new Date()}
              onSelectDate={(date: Date) => {
                setStartDate(date.toISOString().split('T')[0] || '');
                setShowStartCalendar(false);
              }}
              onClose={() => setShowStartCalendar(false)}
            />
          </View>
        </Modal>
      )}

      {showEndCalendar && (
        <Modal visible={showEndCalendar} transparent animationType="fade" onRequestClose={() => setShowEndCalendar(false)}>
          <View style={styles.calOverlay}>
            <CalendarPicker
              selectedDate={endDate ? new Date(endDate) : new Date()}
              onSelectDate={(date: Date) => {
                setEndDate(date.toISOString().split('T')[0] || '');
                setShowEndCalendar(false);
              }}
              onClose={() => setShowEndCalendar(false)}
            />
          </View>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  calOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 12,
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  body: {
    maxHeight: 360,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modePillActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  modePillTextActive: {
    color: '#4338CA',
  },
  subConfigBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subConfigLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  monthChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  monthChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  monthChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  monthChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  monthChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dateBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  formatRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  formatPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  formatPillActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  formatPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  formatPillTextActive: {
    color: '#4338CA',
    fontWeight: '800',
  },
  previewBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  previewPeriod: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#4338CA',
    marginBottom: 2,
  },
  previewStats: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  actionsFooter: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
    gap: 8,
  },
  messagingRow: {
    flexDirection: 'row',
    gap: 10,
  },
  whatsappBtn: {
    flex: 1,
    height: 44,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  telegramBtn: {
    flex: 1,
    height: 44,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    backgroundColor: '#F0F9FF',
    borderWidth: 1.5,
    borderColor: '#7DD3FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  whatsappBtnText: {
    color: '#15803D',
    fontSize: 13.5,
    fontWeight: '800',
  },
  telegramBtnText: {
    color: '#0369A1',
    fontSize: 13.5,
    fontWeight: '800',
  },
  primaryShareBtn: {
    height: 44,
    borderRadius: 11,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryShareText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
