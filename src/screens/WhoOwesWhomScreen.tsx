/**
 * KhataCircle — Who Owes Whom (Settlement Matrix)
 * Screen 21 specification: Greedy Heap debt minimization reducing N-way liabilities
 * into at most N - 1 direct transfers, with one-click UPI deep links.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { GroupMember, ExpenseParticipant } from '../types/index';
import { GroupBalanceEngine } from '../services/GroupBalanceEngine';
import { SettlementEngine, SettlementInstruction } from '../services/SettlementEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { DiagonalStripePattern } from '../components/svg/DiagonalStripePattern';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { formatGroupWhatsAppSummary } from '../utils/whatsappSummary';
import { copyTextWithFallback, shareToWhatsAppOrSystem } from '../utils/clipboard';
import { CopyClipboardIcon, WhatsAppBubbleIcon } from '../components/svg/LedgerIcons';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

type RouteProps = RouteProp<RootStackParamList, 'WhoOwesWhom'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'WhoOwesWhom'>;

export const WhoOwesWhomScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId, cycleId } = route.params;
  const { app, profile, colors, isDarkMode, themeMode, language } = useApp();
  const isHinglish = language === 'hinglish' || language === 'en_hinglish';

  const [instructions, setInstructions] = useState<SettlementInstruction[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [profileUpiMap, setProfileUpiMap] = useState<Map<string, string>>(new Map());
  const [groupName, setGroupName] = useState<string>('');
  const [cycleTitle, setCycleTitle] = useState<string>('');
  const [totalSpending, setTotalSpending] = useState<number>(0);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadSettlements = useCallback(async () => {
    if (!app) return;
    try {
      const [groupMembers, expenses, localProfiles, groupRow, cycleRow] = await Promise.all([
        app.groupRepo.getMembers(groupId),
        app.expenseRepo.getExpensesByCycle(cycleId, false),
        app.db.all<{ id: string; upi_id?: string }>('SELECT id, upi_id FROM local_profiles'),
        app.db.get<{ title: string }>('SELECT title FROM groups WHERE id = ?', [groupId]),
        app.db.get<{ cycle_title: string }>('SELECT cycle_title FROM expense_cycles WHERE id = ?', [cycleId]),
      ]);
      const participants: ExpenseParticipant[] = await app.expenseRepo.getParticipantsForExpenses(
        expenses.map((e) => e.id)
      );

      setMembers(groupMembers);
      setGroupName(groupRow?.title || '');
      setCycleTitle(cycleRow?.cycle_title || '');
      setTotalSpending(expenses.reduce((sum, e) => sum + e.totalAmount, 0));

      const upiMap = new Map<string, string>();
      for (const p of localProfiles) {
        if (p.upi_id) upiMap.set(p.id, p.upi_id);
      }
      setProfileUpiMap(upiMap);

      const memberIds = groupMembers.map((m) => m.profileId || m.userId || m.userEmail || m.id);
      const engineMode = profile?.settlementEngine || 'classic';

      const balances = GroupBalanceEngine.calculateCycleBalances({
        cycleId,
        memberProfileIds: memberIds,
        expenses,
        participants,
      });
      const calculated = SettlementEngine.computeSettlements({
        mode: engineMode,
        expenses,
        participants,
        standings: balances.memberList,
      });

      setInstructions(calculated);
    } catch (err) {
      console.warn('Failed to calculate settlements:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId, cycleId, profile?.settlementEngine]);

  useEffect(() => {
    void loadSettlements();
  }, [loadSettlements]);

  const getMemberDisplayName = (pId: string, useActualName = false): string => {
    const found = members.find((m) => m.userId === pId || m.profileId === pId || m.userEmail === pId);
    if (profile && (pId === profile.id || (profile.googleEmail && pId === profile.googleEmail))) {
      if (useActualName) {
        return profile.displayName || found?.displayName || profile.googleEmail || 'You';
      }
      return 'You';
    }
    return found?.displayName || found?.userEmail || pId;
  };

  const buildSummaryText = (): string => {
    return formatGroupWhatsAppSummary({
      groupName,
      cycleTitle,
      totalSpending,
      instructions: instructions.map((item) => {
        const creditorMember = members.find(
          (m) =>
            m.userId === item.toProfileId ||
            m.profileId === item.toProfileId ||
            m.userEmail === item.toProfileId
        );
        const toUpiId =
          profileUpiMap.get(item.toProfileId) ||
          (creditorMember?.profileId && profileUpiMap.get(creditorMember.profileId)) ||
          (creditorMember?.userId && profileUpiMap.get(creditorMember.userId)) ||
          undefined;
        return {
          fromName: getMemberDisplayName(item.fromProfileId, true),
          toName: getMemberDisplayName(item.toProfileId, true),
          amountRupees: item.amountRupees,
          toUpiId,
        };
      }),
    });
  };

  const handleCopySummary = async () => {
    const result = await copyTextWithFallback(buildSummaryText());
    if (result === 'copied') {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    }
  };

  const handleShareWhatsApp = async () => {
    await shareToWhatsAppOrSystem(buildSummaryText(), 'KhataCircle Settlement Summary');
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <FlatList
        data={instructions}
        keyExtractor={(_, idx) => idx.toString()}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <View style={styles.headerTitleRow}>
              <View>
                <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
                  Who Owes Whom
                </Text>
                <HandDrawnUnderline width={145} height={7} style={{ marginTop: 2 }} />
              </View>
              <View style={[styles.engineBadge, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}>
                <Text style={[styles.engineBadgeText, { color: colors.brandPrimary }]}>
                  {SettlementEngine.getEngineMeta(profile?.settlementEngine || 'classic').badge}
                </Text>
              </View>
            </View>
            <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
              {SettlementEngine.getEngineMeta(profile?.settlementEngine || 'classic').subtitle}
            </Text>

            <View style={styles.summaryActionRow}>
              <TouchableOpacity
                style={[
                  styles.summaryBtn,
                  {
                    backgroundColor: copiedSummary ? colors.assetBg : colors.surface1,
                    borderColor: copiedSummary ? colors.assetPrimary : colors.borderSubtle,
                  },
                ]}
                onPress={handleCopySummary}
                activeOpacity={0.75}
              >
                <CopyClipboardIcon
                  size={16}
                  color={copiedSummary ? colors.assetPrimary : colors.inkPrimary}
                />
                <Text
                  style={[
                    styles.summaryBtnText,
                    { color: copiedSummary ? colors.assetPrimary : colors.inkPrimary },
                  ]}
                  numberOfLines={1}
                >
                  {copiedSummary ? 'Copied' : 'Copy'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.summaryBtn,
                  { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                ]}
                onPress={handleShareWhatsApp}
                activeOpacity={0.75}
              >
                <WhatsAppBubbleIcon size={16} color="#FFFFFF" />
                <Text style={[styles.summaryBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                  WhatsApp
                </Text>
              </TouchableOpacity>
            </View>
          </>
        }
        ListEmptyComponent={
          <View
            style={{
              borderRadius: 16,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              backgroundColor: colors.surface1,
              marginTop: 8,
            }}
          >
            <DiagonalStripePattern />
            <EmptyStateView
              icon="⚖️"
              title="All Debts Settled!"
              description={
                isHinglish
                  ? 'Everyone in this Circle is all squared up. Sabhi hisaab barabar hai!'
                  : 'Everyone in this Circle is all squared up.'
              }
            />
          </View>
        }
        renderItem={({ item, index }) => {
          const debtorName = getMemberDisplayName(item.fromProfileId);
          const creditorName = getMemberDisplayName(item.toProfileId);
          const isUserDebtor = debtorName === 'You';
          const isUserCreditor = creditorName === 'You';

          const hinglishStatement = isHinglish
            ? isUserDebtor
              ? `Aapne ${creditorName} ko dene hain`
              : isUserCreditor
              ? `${debtorName} aapko dega`
              : `${debtorName} → ${creditorName}`
            : isUserDebtor
            ? `You owe ${creditorName}`
            : isUserCreditor
            ? `${debtorName} owes you`
            : `${debtorName} → ${creditorName}`;

          return (
            <View
              style={[
                styles.compactCard,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              ]}
            >
              <View
                style={[
                  styles.cardAccentBar,
                  isUserDebtor
                    ? styles.accentBarDebtor
                    : isUserCreditor
                    ? styles.accentBarCreditor
                    : { backgroundColor: colors.brandPrimary },
                ]}
              />

              <View style={styles.compactTopRow}>
                <View style={styles.compactLeft}>
                  <View style={styles.compactAvatarPair}>
                    <View style={[styles.compactAvatar, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                      <Text style={[styles.compactAvatarText, { color: colors.inkPrimary }]}>
                        {debtorName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.compactArrow, { color: colors.inkTertiary }]}>→</Text>
                    <View style={[styles.compactAvatar, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}>
                      <Text style={[styles.compactAvatarText, { color: colors.brandPrimary }]}>
                        {creditorName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.compactNames, { color: colors.inkPrimary }]} numberOfLines={1}>
                      {debtorName} → {creditorName}
                    </Text>
                    <Text style={[styles.compactSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                      {hinglishStatement}
                    </Text>
                  </View>
                </View>

                <View style={styles.compactRight}>
                  <View
                    style={[
                      styles.compactStatusPill,
                      isUserDebtor
                        ? styles.statusPillDebtor
                        : isUserCreditor
                        ? styles.statusPillCreditor
                        : { backgroundColor: colors.surface2 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.compactStatusText,
                        isUserDebtor
                          ? { color: colors.liabilityPrimary }
                          : isUserCreditor
                          ? { color: colors.assetPrimary }
                          : { color: colors.inkSecondary },
                      ]}
                    >
                      {isUserDebtor ? 'YOU PAY' : isUserCreditor ? 'YOU GET' : 'PEER'}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.compactAmount,
                      {
                        color: isUserDebtor
                          ? colors.liabilityPrimary
                          : isUserCreditor
                          ? colors.assetPrimary
                          : colors.inkPrimary,
                      },
                    ]}
                  >
                    {formatCurrency(item.amountRupees)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.compactPayBtn,
                  isUserDebtor
                    ? themeMode === 'dim'
                      ? { backgroundColor: colors.liabilityDark, borderColor: colors.liabilityPrimary }
                      : styles.payBtnHighlighted
                    : isUserCreditor
                    ? themeMode === 'dim'
                      ? { backgroundColor: colors.assetDark, borderColor: colors.assetPrimary }
                      : styles.payBtnCreditor
                    : { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.borderSubtle },
                ]}
                onPress={() => {
                  const creditorMember = members.find(
                    (m) =>
                      m.userId === item.toProfileId ||
                      m.profileId === item.toProfileId ||
                      m.userEmail === item.toProfileId
                  );
                  const payeeUpi =
                    profileUpiMap.get(item.toProfileId) ||
                    (creditorMember?.profileId && profileUpiMap.get(creditorMember.profileId)) ||
                    (creditorMember?.userId && profileUpiMap.get(creditorMember.userId)) ||
                    undefined;

                  navigation.navigate('SettlementView', {
                    settlementId: `settlement_${index}`,
                    amount: item.amountRupees,
                    payeeName: creditorName,
                    payeeUpiId: payeeUpi,
                  });
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.compactPayBtnText,
                    { color: isUserDebtor || isUserCreditor ? '#FFFFFF' : colors.inkPrimary },
                  ]}
                >
                  {isUserDebtor
                    ? `Pay ${formatCurrency(item.amountRupees)} via UPI`
                    : isUserCreditor
                    ? `Request ${formatCurrency(item.amountRupees)}`
                    : 'View Settlement Details'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  summaryActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  summaryBtn: {
    flex: 1,
    height: 42,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  engineBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  engineBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#4338CA',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 20,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
    position: 'relative',
    overflow: 'hidden',
  },
  cardDebtor: {
    borderColor: '#FECACA',
    backgroundColor: '#FFFFFF',
    shadowColor: '#EF4444',
    shadowOpacity: 0.08,
  },
  cardCreditor: {
    borderColor: '#A7F3D0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#10B981',
    shadowOpacity: 0.08,
  },
  cardAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  accentBarDebtor: {
    backgroundColor: '#EF4444',
  },
  accentBarCreditor: {
    backgroundColor: '#10B981',
  },
  accentBarNeutral: {
    backgroundColor: '#94A3B8',
  },
  directionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 4,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  directionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  directionHinglish: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '500',
  },
  textDebtor: {
    color: '#DC2626',
  },
  textCreditor: {
    color: '#059669',
  },
  textNeutral: {
    color: '#0F172A',
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  statusPillDebtor: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  statusPillCreditor: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  statusPillNeutral: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statusPillTextDebtor: {
    color: '#B91C1C',
  },
  statusPillTextCreditor: {
    color: '#15803D',
  },
  statusPillTextNeutral: {
    color: '#475569',
  },
  transferFlow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  personBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniHighlight: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  avatarMiniText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
  },
  personTextCol: {
    flex: 1,
  },
  personRole: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  personName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 1,
  },
  arrowBox: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  arrowIcon: {
    fontSize: 16,
    color: '#94A3B8',
    fontWeight: 'bold',
    marginBottom: 2,
  },
  amountPillWrapper: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  amountPillDebtor: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  amountPillCreditor: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  amountPillNeutral: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  amountPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  amountTextDebtor: {
    color: '#DC2626',
  },
  amountTextCreditor: {
    color: '#059669',
  },
  amountTextNeutral: {
    color: '#2563EB',
  },
  payBtn: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  payBtnHighlighted: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  payBtnCreditor: {
    backgroundColor: '#059669',
    borderColor: '#059669',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  payBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  payBtnTextHighlighted: {
    color: '#FFFFFF',
  },
  payBtnTextCreditor: {
    color: '#FFFFFF',
  },
  payBtnSubtext: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  payBtnSubtextHighlighted: {
    color: 'rgba(255, 255, 255, 0.9)',
  },
  payBtnSubtextCreditor: {
    color: 'rgba(255, 255, 255, 0.9)',
  },
  compactCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  compactLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactAvatarPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  compactAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactAvatarText: {
    fontSize: 12,
    fontWeight: '800',
  },
  compactArrow: {
    fontSize: 12,
    fontWeight: '700',
  },
  compactNames: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  compactSub: {
    fontSize: 12,
    marginTop: 1,
  },
  compactRight: {
    alignItems: 'flex-end',
    gap: 3,
  },
  compactStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  compactStatusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  compactAmount: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  compactPayBtn: {
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactPayBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
