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
  TouchableOpacity,
  TextInput,
  StyleSheet,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { HistoricalCycleReport } from '../services/HistoricalReportService';
import { GroupExpense, GroupMember } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { copyTextWithFallback, shareToWhatsAppOrSystem } from '../utils/clipboard';
import { CopyClipboardIcon, WhatsAppBubbleIcon } from '../components/svg/LedgerIcons';

type RouteProps = RouteProp<RootStackParamList, 'HistoricalReport'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'HistoricalReport'>;

export const HistoricalReportScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { cycleId } = route.params;
  const { app, profile, colors, isDarkMode, themeMode } = useApp();

  const [report, setReport] = useState<HistoricalCycleReport | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    async function loadReport() {
      if (!app) return;
      try {
        const [r, localProfiles] = await Promise.all([
          app.historicalReportService.getCycleReport(cycleId),
          app.db.all<{ id: string; display_name?: string; google_email?: string }>(
            'SELECT id, display_name, google_email FROM local_profiles'
          ),
        ]);
        setReport(r);

        const nameMap: Record<string, string> = {};
        for (const lp of localProfiles) {
          const nm = lp.display_name || lp.google_email;
          if (nm) {
            nameMap[lp.id] = nm;
            if (lp.google_email) nameMap[lp.google_email] = nm;
          }
        }
        setProfileNames(nameMap);

        if (r?.cycle?.groupId) {
          const grpMembers = await app.groupRepo.getMembers(r.cycle.groupId);
          setMembers(grpMembers);
        }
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
    return Number.isNaN(d.getTime())
      ? fallback
      : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const getMemberName = (pId: string): string => {
    if (!pId) return 'Member';
    const m = members.find(
      (mem) =>
        mem.profileId === pId ||
        mem.userId === pId ||
        mem.userEmail === pId ||
        mem.id === pId
    );
    if (profile && (pId === profile.id || (profile.googleEmail && pId === profile.googleEmail))) {
      return profile.displayName || m?.displayName || profile.googleEmail || 'You';
    }
    if (m?.displayName) return m.displayName;
    if (m?.userEmail) return m.userEmail;
    if (profileNames[pId]) return profileNames[pId];
    return 'Member';
  };

  const memberBalances = report.snapshotData?.memberBalances || [];
  const settlements = report.snapshotData?.settlementInstructions || [];

  const handleSaveRename = async () => {
    if (!app) return;
    const trimmed = renameText.trim();
    if (!trimmed) {
      setIsRenaming(false);
      return;
    }
    await app.historicalReportService.renameCycle(cycleId, trimmed);
    setReport((prev) => (prev ? { ...prev, cycle: { ...prev.cycle, cycleTitle: trimmed } } : prev));
    setIsRenaming(false);
  };

  const buildReportShareText = (): string => {
    const startLabel = formatSafeDate(report.cycle.startDate, 'Cycle Start');
    const endLabel = formatSafeDate(report.cycle.closedDate || report.snapshotData?.closedAt, 'Archived');
    const lines: string[] = [
      `📒 *KhataCircle Past Cycle Report*`,
      `📁 *${report.cycle.cycleTitle}*`,
      `🗓️ ${startLabel} — ${endLabel}`,
      `💰 Total Spending: *${formatCurrency(report.cycle.totalSpending || 0)}* (${report.expenses.length} expenses)`,
    ];

    if (memberBalances.length > 0) {
      lines.push('');
      lines.push('👥 *Member Contributions:*');
      for (const mb of memberBalances) {
        const net = mb.netBalanceRupees;
        const netStr =
          net > 0.01
            ? `+${formatCurrency(net)}`
            : net < -0.01
            ? `-${formatCurrency(Math.abs(net))}`
            : 'Settled';
        lines.push(`• ${getMemberName(mb.profileId)}: Paid ${formatCurrency(mb.totalPaidRupees)} (${netStr})`);
      }
    }

    if (settlements.length > 0) {
      lines.push('');
      lines.push('💸 *Final Settlements:*');
      for (const st of settlements) {
        lines.push(`• ${getMemberName(st.fromProfileId)} → ${getMemberName(st.toProfileId)}: *${formatCurrency(st.amountRupees)}*`);
      }
    }

    if (report.expenses.length > 0) {
      lines.push('');
      lines.push('🧾 *Expenses:*');
      for (const exp of report.expenses) {
        const cleanDesc = extractTransactionMetaFromNote(exp.description).cleanText || exp.description;
        lines.push(`• ${cleanDesc} — ${formatCurrency(exp.totalAmount || 0)} (by ${getMemberName(exp.payerProfileId)})`);
      }
    }

    lines.push('');
    lines.push('— Sent via KhataCircle');
    return lines.join('\n');
  };

  const handleCopyReport = async () => {
    const res = await copyTextWithFallback(buildReportShareText());
    if (res === 'copied') {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    }
  };

  const handleShareReport = async () => {
    await shareToWhatsAppOrSystem(buildReportShareText(), report.cycle.cycleTitle || 'Past Cycle Report');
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

        {isRenaming ? (
          <View style={styles.renameRow}>
            <TextInput
              style={[
                styles.renameInput,
                {
                  backgroundColor: colors.surface2,
                  borderColor: colors.brandPrimary,
                  color: colors.inkPrimary,
                },
              ]}
              value={renameText}
              onChangeText={setRenameText}
              placeholder="Cycle name..."
              placeholderTextColor={colors.inkTertiary}
              autoFocus
              maxLength={48}
            />
            <TouchableOpacity
              style={[styles.renameSaveBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={() => void handleSaveRename()}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.renameCancelBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
              onPress={() => setIsRenaming(false)}
            >
              <Text style={{ color: colors.inkSecondary, fontSize: 12.5, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Text style={[styles.cycleTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
              {report.cycle.cycleTitle}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setRenameText(report.cycle.cycleTitle);
                setIsRenaming(true);
              }}
              style={[styles.renameIconBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ fontSize: 13 }}>✏️</Text>
            </TouchableOpacity>
          </View>
        )}
        <Text style={[styles.dateSub, { color: colors.inkSecondary }]}>
          {formatSafeDate(report.cycle.startDate, 'Cycle Start')} —{' '}
          {formatSafeDate(report.cycle.closedDate || report.snapshotData?.closedAt, 'Archived')}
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

        <View style={styles.shareRow}>
          <TouchableOpacity
            style={[
              styles.shareBtn,
              {
                backgroundColor: copiedReport ? colors.assetBg : colors.surface2,
                borderColor: copiedReport ? colors.assetPrimary : colors.borderSubtle,
              },
            ]}
            onPress={() => void handleCopyReport()}
            activeOpacity={0.75}
          >
            <CopyClipboardIcon size={15} color={copiedReport ? colors.assetPrimary : colors.inkPrimary} />
            <Text style={[styles.shareBtnText, { color: copiedReport ? colors.assetPrimary : colors.inkPrimary }]}>
              {copiedReport ? 'Copied' : 'Copy Report'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.shareBtn,
              { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
            ]}
            onPress={() => void handleShareReport()}
            activeOpacity={0.75}
          >
            <WhatsAppBubbleIcon size={15} color={colors.brandPrimary} />
            <Text style={[styles.shareBtnText, { color: colors.brandPrimary }]}>Share Report</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Member Contributions & Standing */}
      {memberBalances.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
            Member Contributions ({memberBalances.length})
          </Text>
          <View style={[styles.snapshotCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
            {memberBalances.map((mb, idx) => {
              const isPositive = mb.netBalanceRupees > 0.01;
              const isNegative = mb.netBalanceRupees < -0.01;
              const standingColor = isPositive
                ? colors.assetPrimary
                : isNegative
                ? colors.liabilityPrimary
                : colors.inkTertiary;
              return (
                <View
                  key={mb.profileId}
                  style={[
                    styles.memberRow,
                    idx < memberBalances.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.memberName, { color: colors.inkPrimary }]}>
                      {getMemberName(mb.profileId)}
                    </Text>
                    <Text style={[styles.memberSub, { color: colors.inkSecondary }]}>
                      Paid {formatCurrency(mb.totalPaidRupees)} • Share {formatCurrency(mb.totalShareRupees)}
                    </Text>
                  </View>
                  <Text style={[styles.memberStanding, { color: standingColor }]}>
                    {isPositive
                      ? `+${formatCurrency(mb.netBalanceRupees)}`
                      : isNegative
                      ? `-${formatCurrency(Math.abs(mb.netBalanceRupees))}`
                      : 'Settled'}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Final Settlement Summary */}
      {settlements.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
            Final Settlement Snapshot ({settlements.length})
          </Text>
          <View style={[styles.snapshotCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
            {settlements.map((st, idx) => (
              <View
                key={`${st.fromProfileId}_${st.toProfileId}_${idx}`}
                style={[
                  styles.memberRow,
                  idx < settlements.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <Text style={[styles.settlementText, { color: colors.inkPrimary, flex: 1 }]}>
                  <Text style={{ fontWeight: '800' }}>{getMemberName(st.fromProfileId)}</Text>
                  <Text style={{ color: colors.inkTertiary }}> → </Text>
                  <Text style={{ fontWeight: '800' }}>{getMemberName(st.toProfileId)}</Text>
                </Text>
                <Text style={[styles.settlementAmt, { color: colors.brandPrimary }]}>
                  {formatCurrency(st.amountRupees)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      {/* Itemized Expenses (Tappable for full breakdown) */}
      <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
        Itemized Expenses ({report.expenses.length})
      </Text>

      {report.expenses.map((exp: GroupExpense) => (
        <TouchableOpacity
          key={exp.id}
          activeOpacity={0.75}
          onPress={() => navigation.navigate('ExpenseDetail', { expenseId: exp.id })}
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
              Paid by {getMemberName(exp.payerProfileId)} • {formatSafeDate(exp.expenseDate, 'Recorded')} • {exp.splitType} split
            </Text>
            {exp.category ? (
              <Text style={[styles.expShop, { color: colors.inkTertiary }]}>
                {exp.category}{exp.shopBusinessName ? ` • 🏪 ${exp.shopBusinessName}` : ''}
              </Text>
            ) : exp.shopBusinessName ? (
              <Text style={[styles.expShop, { color: colors.inkTertiary }]}>
                🏪 {exp.shopBusinessName}
              </Text>
            ) : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.expAmount, { color: colors.inkPrimary }]}>
              {formatCurrency(exp.totalAmount || 0)}
            </Text>
            <Text style={{ fontSize: 11, color: colors.inkTertiary, marginTop: 2 }}>Details ›</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  snapshotCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 16,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 10,
  },
  memberName: { fontSize: 14, fontWeight: '700' },
  memberSub: { fontSize: 11.5, marginTop: 2 },
  memberStanding: { fontSize: 13.5, fontWeight: '800' },
  settlementText: { fontSize: 13.5 },
  settlementAmt: { fontSize: 14, fontWeight: '800' },
  renameIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    marginBottom: 4,
  },
  renameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
  },
  renameSaveBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  renameCancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 12,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    borderWidth: 1.5,
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '700',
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
