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
  ActivityIndicator,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupMember, ExpenseParticipant } from '../types/index';
import { GroupBalanceEngine } from '../services/GroupBalanceEngine';
import { SettlementEngine, SettlementInstruction } from '../services/SettlementEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';

type RouteProps = RouteProp<RootStackParamList, 'WhoOwesWhom'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'WhoOwesWhom'>;

export const WhoOwesWhomScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId, cycleId } = route.params;
  const { app, profile } = useApp();

  const [instructions, setInstructions] = useState<SettlementInstruction[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [profileUpiMap, setProfileUpiMap] = useState<Map<string, string>>(new Map());
  const [isLoading, setIsLoading] = useState(true);

  const loadSettlements = useCallback(async () => {
    if (!app) return;
    try {
      const [groupMembers, expenses, rawParticipants, localProfiles] = await Promise.all([
        app.groupRepo.getMembers(groupId),
        app.expenseRepo.getExpensesByCycle(cycleId, false),
        app.db.all<any>('SELECT * FROM expense_participants'),
        app.db.all<{ id: string; upi_id?: string }>('SELECT id, upi_id FROM local_profiles'),
      ]);

      const participants: ExpenseParticipant[] = rawParticipants.map((p) => ({
        id: p.id,
        expenseId: p.expenseId || p.expense_id,
        profileId: p.profileId || p.profile_id,
        allocatedShare: Number(p.allocatedShare !== undefined ? p.allocatedShare : p.allocated_share) || 0,
        isManualOverride: p.isManualOverride !== undefined ? p.isManualOverride : p.is_manual_override === 1,
        createdAt: p.createdAt || p.created_at || '',
        updatedAt: p.updatedAt || p.updated_at || '',
      }));

      setMembers(groupMembers);

      const upiMap = new Map<string, string>();
      for (const p of localProfiles) {
        if (p.upi_id) upiMap.set(p.id, p.upi_id);
      }
      setProfileUpiMap(upiMap);

      const memberIds = groupMembers.map((m) => m.userId || m.profileId || m.userEmail);
      const engineMode = profile?.settlementEngine || 'classic';

      let calculated: SettlementInstruction[] = [];
      if (engineMode === 'classic') {
        calculated = SettlementEngine.calculateClassicSettlements(expenses, participants);
      } else {
        const balances = GroupBalanceEngine.calculateCycleBalances({
          cycleId,
          memberProfileIds: memberIds,
          expenses,
          participants,
        });
        calculated = SettlementEngine.calculateSettlementInstructions(balances.memberList);
      }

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

  const getMemberDisplayName = (pId: string): string => {
    if (profile && (pId === profile.id || (profile.googleEmail && pId === profile.googleEmail))) return 'You';
    const found = members.find((m) => m.userId === pId || m.profileId === pId || m.userEmail === pId);
    return found?.displayName || found?.userEmail || pId;
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <OfflineBanner />

      <FlatList
        data={instructions}
        keyExtractor={(_, idx) => idx.toString()}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <View style={styles.headerTitleRow}>
              <Text style={styles.title}>Who Owes Whom • Kisko Kitna Dena Hai</Text>
              <View style={styles.engineBadge}>
                <Text style={styles.engineBadgeText}>
                  {(profile?.settlementEngine || 'classic') === 'classic'
                    ? '⚡ Classic (Direct Hisaab)'
                    : '🧠 Advance (Min Transfers)'}
                </Text>
              </View>
            </View>
            <Text style={styles.subtitle}>
              {(profile?.settlementEngine || 'classic') === 'classic'
                ? 'Direct bilateral hisaab — Jisse lena ya dena hai, direct unhi ke sath hisaab barabar karein.'
                : 'Greedy debt optimization — Kam se kam payments mein sabhi group expenses ka hisaab barabar karein.'}
            </Text>
          </>
        }
        ListEmptyComponent={
          <EmptyStateView
            icon="⚖️"
            title="All Debts Settled!"
            description="Everyone in this Circle is all squared up. Sabhi hisaab barabar hai!"
          />
        }
        renderItem={({ item, index }) => {
          const debtorName = getMemberDisplayName(item.fromProfileId);
          const creditorName = getMemberDisplayName(item.toProfileId);
          const isUserDebtor = debtorName === 'You';
          const isUserCreditor = creditorName === 'You';

          let statement = '';
          let hinglishStatement = '';

          if (isUserDebtor) {
            statement = `You will pay ₹${item.amountRupees} to ${creditorName}`;
            hinglishStatement = `Aapne ${creditorName} ko ₹${item.amountRupees} dene hain`;
          } else if (isUserCreditor) {
            statement = `${debtorName} will pay ₹${item.amountRupees} to you`;
            hinglishStatement = `${debtorName} aapko ₹${item.amountRupees} dega`;
          } else {
            statement = `${debtorName} will pay ₹${item.amountRupees} to ${creditorName}`;
            hinglishStatement = `${debtorName} ${creditorName} ko ₹${item.amountRupees} dega`;
          }

          return (
            <View
              style={[
                styles.card,
                isUserDebtor && styles.cardDebtor,
                isUserCreditor && styles.cardCreditor,
              ]}
            >
              {/* Card Top Accent Indicator */}
              <View
                style={[
                  styles.cardAccentBar,
                  isUserDebtor
                    ? styles.accentBarDebtor
                    : isUserCreditor
                    ? styles.accentBarCreditor
                    : styles.accentBarNeutral,
                ]}
              />

              {/* Simplified Clear Direction Banner */}
              <View style={styles.directionHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text
                    style={[
                      styles.directionTitle,
                      isUserDebtor
                        ? styles.textDebtor
                        : isUserCreditor
                        ? styles.textCreditor
                        : styles.textNeutral,
                    ]}
                  >
                    {statement}
                  </Text>
                  <Text style={styles.directionHinglish}>
                    👉 {hinglishStatement}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    isUserDebtor
                      ? styles.statusPillDebtor
                      : isUserCreditor
                      ? styles.statusPillCreditor
                      : styles.statusPillNeutral,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      isUserDebtor
                        ? styles.statusPillTextDebtor
                        : isUserCreditor
                        ? styles.statusPillTextCreditor
                        : styles.statusPillTextNeutral,
                    ]}
                  >
                    {isUserDebtor ? '● YOU PAY' : isUserCreditor ? '● YOU GET' : 'PEER SETTLEMENT'}
                  </Text>
                </View>
              </View>

              {/* Enhanced Tactile Transfer Flow */}
              <View style={styles.transferFlow}>
                <View style={styles.personBox}>
                  <View style={[styles.avatarMini, isUserDebtor && styles.avatarMiniHighlight]}>
                    <Text style={styles.avatarMiniText}>
                      {debtorName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.personTextCol}>
                    <Text style={styles.personRole}>Dene Wala (Debtor)</Text>
                    <Text style={styles.personName} numberOfLines={1}>{debtorName}</Text>
                  </View>
                </View>

                <View style={styles.arrowBox}>
                  <Text style={styles.arrowIcon}>→</Text>
                  <View
                    style={[
                      styles.amountPillWrapper,
                      isUserDebtor
                        ? styles.amountPillDebtor
                        : isUserCreditor
                        ? styles.amountPillCreditor
                        : styles.amountPillNeutral,
                    ]}
                  >
                    <Text
                      style={[
                        styles.amountPillText,
                        isUserDebtor
                          ? styles.amountTextDebtor
                          : isUserCreditor
                          ? styles.amountTextCreditor
                          : styles.amountTextNeutral,
                      ]}
                    >
                      {formatCurrency(item.amountRupees)}
                    </Text>
                  </View>
                </View>

                <View style={styles.personBox}>
                  <View style={[styles.avatarMini, isUserCreditor && styles.avatarMiniHighlight]}>
                    <Text style={styles.avatarMiniText}>
                      {creditorName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.personTextCol}>
                    <Text style={styles.personRole}>Lene Wala (Creditor)</Text>
                    <Text style={styles.personName} numberOfLines={1}>{creditorName}</Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.payBtn,
                  isUserDebtor && styles.payBtnHighlighted,
                  isUserCreditor && styles.payBtnCreditor,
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
                    styles.payBtnText,
                    isUserDebtor && styles.payBtnTextHighlighted,
                    isUserCreditor && styles.payBtnTextCreditor,
                  ]}
                >
                  {isUserDebtor
                    ? `💸 Pay ₹${item.amountRupees} to ${creditorName} (UPI)`
                    : isUserCreditor
                    ? `📥 Request ₹${item.amountRupees} from ${debtorName}`
                    : `View Details • ${debtorName} will pay ₹${item.amountRupees} to ${creditorName}`}
                </Text>
                <Text
                  style={[
                    styles.payBtnSubtext,
                    isUserDebtor && styles.payBtnSubtextHighlighted,
                    isUserCreditor && styles.payBtnSubtextCreditor,
                  ]}
                >
                  {isUserDebtor
                    ? `Aapne ${creditorName} ko settle karna hai`
                    : isUserCreditor
                    ? `Aapko ${debtorName} se paise milne hain`
                    : `In dono ke beech ka hisaab dekhein`}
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
});
