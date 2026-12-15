/**
 * KhataCircle — Group Workspace Dashboard
 * Modern premium fintech design:
 * 1. Dominant Hero Group Card with corner SVG geometry & cycle metrics
 * 2. Instant action buttons (+ ADD EXPENSE, ⟳ ZERO CYCLE)
 * 3. Quick-action shortcut tabs (Settlements, Members, Past Cycles)
 * 4. Differentiated expense timeline list
 * 5. 100% fluid vertical scrolling via FlatList
 */

import React, { useState, useLayoutEffect, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Modal,
  ScrollView,
  BackHandler,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { useGroupWorkspace } from '../hooks/useGroupWorkspace';
import { formatCurrency, getCurrencySymbol } from '../utils/money';
import { OfflineBanner } from '../components/OfflineBanner';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';
import { PaymentAppIcon, extractPaymentAppFromNote } from '../components/PaymentAppSelector';
import { PrivacyAmount } from '../components/PrivacyAmount';
import { EmptyStateView } from '../components/EmptyStateView';
import { BankCapitalAnimation } from '../components/BankCapitalAnimation';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { ShareNetworkIcon, MembersIcon, RecurringRepeatIcon, EditPencilIcon, TrashActionIcon } from '../components/svg/LedgerIcons';
import { BidirectionalSwipeRow } from '../components/BidirectionalSwipeRow';
import { showUndoSnackbar } from '../components/UndoSnackbar';
import { EditHistoryTable } from '../components/EditHistoryTable';
import {
  LedgerQuickFilterBar,
  QuickDateFilter,
  QuickPaymentFilter,
  filterLedgerItemsByQuickFilters,
} from '../components/LedgerQuickFilterBar';
import { GroupExpense, ExpenseEdit, GroupCategory } from '../types/index';
import { SettlementEngine } from '../services/SettlementEngine';
import { ShareCircleStatementModal } from '../components/ShareCircleStatementModal';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { AvatarBadge } from '../components/AvatarBadge';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { theme } from '../utils/theme';

const CATEGORIES: Array<{ key: GroupCategory; label: string; icon: string }> = [
  { key: 'flatmates', label: 'Flatmates', icon: '🏡' },
  { key: 'trip', label: 'Trip', icon: '✈️' },
  { key: 'food', label: 'Food', icon: '🍕' },
  { key: 'office', label: 'Office', icon: '💼' },
  { key: 'family', label: 'Family', icon: '👨‍👩‍👦' },
  { key: 'other', label: 'Other', icon: '✨' },
];

type RouteProps = RouteProp<RootStackParamList, 'GroupWorkspace'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'GroupWorkspace'>;

export const GroupDashboardScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId } = route.params;
  const { profile, app, colors, isDarkMode, themeMode, privacyMode, language, t } = useApp();
  const isHinglish = language === 'hinglish' || language === 'en_hinglish';
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 8);

  const [selectedExpenseEdits, setSelectedExpenseEdits] = useState<ExpenseEdit[]>([]);
  const [selectedExpenseForEdits, setSelectedExpenseForEdits] = useState<GroupExpense | null>(null);
  const [showEditsModal, setShowEditsModal] = useState(false);
  const [loadingEdits, setLoadingEdits] = useState(false);

  // Edit group details & share state
  const [showEditGroupModal, setShowEditGroupModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<GroupCategory>('other');
  const [editDescription, setEditDescription] = useState('');
  const [editCycleBudgetStr, setEditCycleBudgetStr] = useState('');
  const [isSavingGroup, setIsSavingGroup] = useState(false);
  const [quickDateFilter, setQuickDateFilter] = useState<QuickDateFilter>('all');
  const [quickPaymentFilter, setQuickPaymentFilter] = useState<QuickPaymentFilter>('all');

  const handleShowEdits = async (exp: GroupExpense) => {
    if (!app) return;
    setSelectedExpenseForEdits(exp);
    setShowEditsModal(true);
    setLoadingEdits(true);
    try {
      const history = await app.expenseRepo.getExpenseEdits(exp.id, 2);
      setSelectedExpenseEdits(history);
    } catch (err) {
      console.warn('Failed to load expense edits:', err);
    } finally {
      setLoadingEdits(false);
    }
  };

  const formatDateGroupHeader = (isoDate: string) => {
    try {
      const d = new Date(isoDate);
      const now = new Date();

      const isToday =
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear();

      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      const isYesterday =
        d.getDate() === yesterday.getDate() &&
        d.getMonth() === yesterday.getMonth() &&
        d.getFullYear() === yesterday.getFullYear();

      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = monthNames[d.getMonth()];
      const year = d.getFullYear().toString().slice(-2);
      const base = `${day} ${month} ${year}`;

      if (isToday) return `${base} • Today`;
      if (isYesterday) return `${base} • Yesterday`;
      return base;
    } catch {
      return isoDate;
    }
  };

  const getLocalDateGroupKey = (isoDate?: string | null): string => {
    if (!isoDate) return '';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const { group, isPendingApproval, cycle, members, expenses, participants, balances, isLoading, isRefreshing, reload } =
    useGroupWorkspace(groupId);

  const handleSwipeDeleteExpense = (exp: GroupExpense) => {
    if (!app || !profile) return;
    const execute = async () => {
      try {
        await app.expenseRepo.softDeleteExpense(exp.id, profile.id, 'Deleted by user');
        await reload();
        showUndoSnackbar({
          message: 'Expense moved to Circle Bin',
          onUndo: async () => {
            await app.expenseRepo.restoreExpense(exp.id);
            await reload();
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to move expense to Bin';
        if (Platform.OS === 'web') {
          window.alert(msg);
        } else {
          Alert.alert('Delete Failed', msg);
        }
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Move "${exp.description}" to Bin?`)) {
        void execute();
      }
      return;
    }

    Alert.alert('Move to Bin?', `Move "${exp.description}" to Bin? You can restore it later.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move to Bin', style: 'destructive', onPress: () => void execute() },
    ]);
  };

  const handleOpenEditGroup = () => {
    if (!group) return;
    setEditTitle(group.title || '');
    setEditCategory(group.category || 'other');
    setEditDescription(group.description || '');
    setEditCycleBudgetStr(group.cycleBudget ? String(group.cycleBudget) : '');
    setShowEditGroupModal(true);
  };

  const handleSaveGroup = async () => {
    if (!app || !group) return;
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      Alert.alert('Required', 'Please enter a group name.');
      return;
    }

    setIsSavingGroup(true);
    try {
      await app.groupRepo.updateGroup(group.id, {
        title: trimmedTitle,
        category: editCategory,
        description: editDescription.trim(),
      });
      await app.groupRepo.updateGroupBudget(group.id, parseFloat(editCycleBudgetStr) || undefined);
      setShowEditGroupModal(false);
      await reload();
      Alert.alert('Success', 'Group details updated successfully.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update group details';
      Alert.alert('Error', msg);
    } finally {
      setIsSavingGroup(false);
    }
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: 'Circle Workspace',
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => navigation.navigate('MainTabs', { screen: 'circles' } as any)}
          style={{ marginRight: 12, paddingVertical: 4, paddingHorizontal: 6 }}
          activeOpacity={0.7}
        >
          <Text style={{ fontSize: 16, color: '#4F46E5', fontWeight: '700' }}>‹ Groups</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  useEffect(() => {
    const onBackPress = () => {
      navigation.navigate('MainTabs', { screen: 'circles' } as any);
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    if (app && groupId) {
      app.recurringExpenseEngine.checkAndProcessRecurringExpenses(groupId).catch((err) => {
        console.warn('Auto recurring expense check failed:', err);
      });
    }
  }, [app, groupId]);

  const getMemberDisplayName = (pId: string): string => {
    if (!pId) return 'Member';
    if (
      profile &&
      (pId === profile.id ||
        (profile.googleEmail && pId.toLowerCase() === profile.googleEmail.toLowerCase()))
    ) {
      return 'You';
    }
    const found = members.find(
      (m) =>
        m.userId === pId ||
        (m as any).profileId === pId ||
        (m.userEmail && m.userEmail.toLowerCase() === pId.toLowerCase()) ||
        (m as any).id === pId ||
        (m.displayName && m.displayName.toLowerCase() === pId.toLowerCase())
    );
    if (found?.displayName) return found.displayName;
    if (found?.userEmail) {
      const prefix = found.userEmail.split('@')[0] || '';
      const clean = prefix.split('_')[0] || prefix;
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    }
    if (pId.includes('@')) {
      const prefix = pId.split('@')[0] || '';
      const clean = prefix.split('_')[0] || prefix;
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    }
    return pId || 'Member';
  };

  const engineMode = profile?.settlementEngine || 'classic';

  const simplifiedSettlements = React.useMemo(() => {
    try {
      const instructions = SettlementEngine.computeSettlements({
        mode: engineMode,
        expenses,
        participants: participants || [],
        standings: balances?.memberList || [],
      });

      return instructions.map((item) => {
        const fromName = getMemberDisplayName(item.fromProfileId);
        const toName = getMemberDisplayName(item.toProfileId);
        const isUserFrom = fromName === 'You';
        const isUserTo = toName === 'You';

        let text = '';
        let hinglish = '';

        const formattedAmt = formatCurrency(item.amountRupees);
        if (isUserFrom) {
          text = `You will pay ${formattedAmt} to ${toName}`;
          hinglish = isHinglish ? `Aapne ${toName} ko ${formattedAmt} dene hain` : `${toName} is owed ${formattedAmt}`;
        } else if (isUserTo) {
          text = `${fromName} will pay ${formattedAmt} to you`;
          hinglish = isHinglish ? `${fromName} aapko ${formattedAmt} dega` : `${fromName} owes you ${formattedAmt}`;
        } else {
          text = `${fromName} will pay ${formattedAmt} to ${toName}`;
          hinglish = isHinglish ? `${fromName} ${toName} ko ${formattedAmt} dega` : `${fromName} → ${toName}`;
        }

        return {
          ...item,
          fromName,
          toName,
          isUserFrom,
          isUserTo,
          text,
          hinglish,
        };
      });
    } catch {
      return [];
    }
  }, [engineMode, expenses, participants, balances, members, profile]);

  const sortedExpenses = React.useMemo(() => {
    const sorted = [...expenses].sort((a, b) => {
      const dateDiff = new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
    return filterLedgerItemsByQuickFilters(
      sorted,
      (e) => e.expenseDate,
      (e) => e.description,
      quickDateFilter,
      quickPaymentFilter
    );
  }, [expenses, quickDateFilter, quickPaymentFilter]);

  if (isLoading && !isRefreshing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  if (!group) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas }]}>
        <EmptyStateView
          title="Group Not Found"
          description="This Group may have been removed or does not exist."
          actionLabel="Go Back"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  if (isPendingApproval) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, justifyContent: 'center', padding: 24 }]}>
        <View
          style={{
            backgroundColor: colors.surface1,
            borderRadius: 20,
            padding: 24,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 40, marginBottom: 12 }}>⏳</Text>
          <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309', letterSpacing: 0.5 }}>
              VERIFICATION PENDING
            </Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.inkPrimary, textAlign: 'center', marginBottom: 8 }}>
            {group.title}
          </Text>
          <Text style={{ fontSize: 14, color: colors.inkSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 20 }}>
            Your join request has been sent to the Circle owner. Once approved, members, expenses, and settlement balances will appear here automatically.
          </Text>
          <TouchableOpacity
            style={{
              backgroundColor: colors.brandPrimary,
              paddingHorizontal: 22,
              paddingVertical: 12,
              borderTopLeftRadius: 14,
              borderTopRightRadius: 0,
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 14,
              marginBottom: 12,
            }}
            onPress={() => void reload()}
            activeOpacity={0.8}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
              {isRefreshing ? 'Checking...' : t('group.checkApproval')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.inkSecondary }}>{t('group.backToCircles')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const userStanding = profile && balances?.memberBalances ? balances.memberBalances.get(profile.id) : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <FlatList
        style={styles.flatList}
        data={sortedExpenses}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={
          <>
            {/* 1. HERO GROUP CARD */}
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: colors.surface1,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <DecorativeCorner variant="brand" size={90} opacity={0.25} position="top-right" />

              <View style={styles.heroContent}>
                <View style={styles.titleRow}>
                  <TouchableOpacity
                    style={styles.titleTextCol}
                    onPress={handleOpenEditGroup}
                    activeOpacity={0.7}
                  >
                    <View style={styles.groupTitleRow}>
                      <Text
                        style={[
                          styles.groupTitle,
                          {
                            color: colors.inkPrimary,
                            fontFamily: theme.typography.fonts.headingBold,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {group.title}
                      </Text>
                      <View
                        style={[
                          styles.editGroupChip,
                          { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                        ]}
                      >
                        <EditPencilIcon size={13} color={colors.brandPrimary} />
                      </View>
                    </View>
                    <View style={styles.memberSubRow}>
                      <Text style={[styles.memberSub, { color: colors.inkSecondary }]}>
                        {members.length} {members.length === 1 ? 'member' : 'members'} •{' '}
                      </Text>
                      <Text style={styles.activeCycleGreen}>
                        {cycle?.cycleTitle || 'Cycle #1'}
                      </Text>
                      {group.category ? (
                        <View
                          style={[
                            styles.categoryInlinePill,
                            { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                          ]}
                        >
                          <Text style={[styles.categoryBadgeText, { color: colors.inkSecondary }]}>
                            {CATEGORIES.find((c) => c.key === group.category)?.icon || '✨'}{' '}
                            {CATEGORIES.find((c) => c.key === group.category)?.label || group.category}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {group.description ? (
                      <Text style={[styles.groupDescriptionText, { color: colors.inkSecondary }]} numberOfLines={2}>
                        📝 {group.description}
                      </Text>
                    ) : null}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.headerShareBtn,
                      { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                    ]}
                    onPress={() => setShowShareModal(true)}
                    activeOpacity={0.65}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <ShareNetworkIcon size={19} color={colors.brandPrimary} />
                  </TouchableOpacity>
                </View>

                {/* Financial Breakdown Grid */}
                <View
                  style={[
                    styles.metricsBox,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  ]}
                >
                  <View style={styles.metricItem}>
                    <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>TOTAL SPENT</Text>
                    {isHinglish ? <Text style={[styles.metricHinglish, { color: colors.inkTertiary }]}>Kul Kharcha</Text> : null}
                    <PrivacyAmount
                      privacyMode={privacyMode}
                      showHint
                      hintColor={colors.inkTertiary}
                      style={[styles.metricValue, { color: colors.inkPrimary }]}
                    >
                      <Text style={[styles.metricValue, { color: colors.inkPrimary }]}>
                        {formatCurrency(cycle?.totalSpending || 0)}
                      </Text>
                    </PrivacyAmount>
                  </View>

                  <View style={[styles.metricDivider, { backgroundColor: colors.borderSubtle }]} />

                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>
                      {userStanding && userStanding.netBalanceRupees > 0
                        ? language === 'hinglish'
                          ? 'AAPKO MILENGE'
                          : 'YOU GET'
                        : userStanding && userStanding.netBalanceRupees < 0
                        ? language === 'hinglish'
                          ? 'AAPNE DENE HAIN'
                          : 'YOU GAVE'
                        : language === 'hinglish'
                        ? 'HISAAB BARABAR'
                        : 'SETTLED'}
                    </Text>
                    {isHinglish ? (
                      <Text style={styles.metricHinglish}>
                        {userStanding && userStanding.netBalanceRupees > 0
                          ? 'Aapko Milega'
                          : userStanding && userStanding.netBalanceRupees < 0
                          ? 'Aapne Dena Hai'
                          : 'Hisaab Barabar'}
                      </Text>
                    ) : null}
                    <PrivacyAmount
                      privacyMode={privacyMode}
                      style={[
                        styles.metricValue,
                        userStanding && userStanding.netBalanceRupees > 0
                          ? styles.textGet
                          : userStanding && userStanding.netBalanceRupees < 0
                          ? styles.textPay
                          : styles.textSettled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.metricValue,
                          userStanding && userStanding.netBalanceRupees > 0
                            ? styles.textGet
                            : userStanding && userStanding.netBalanceRupees < 0
                            ? styles.textPay
                            : styles.textSettled,
                        ]}
                      >
                        {userStanding
                          ? `${userStanding.netBalanceRupees > 0 ? '+ ' : userStanding.netBalanceRupees < 0 ? '- ' : ''}${formatCurrency(Math.abs(userStanding.netBalanceRupees))}`
                          : formatCurrency(0)}
                      </Text>
                    </PrivacyAmount>
                  </View>
                </View>

                {/* Cycle Budget Progress Bar */}
                {group?.cycleBudget && group.cycleBudget > 0 ? (() => {
                  const spent = cycle?.totalSpending || 0;
                  const budget = group.cycleBudget;
                  const ratio = spent / budget;
                  const pct = Math.round(ratio * 100);
                  const fillWidth = `${Math.min(100, Math.max(0, pct))}%` as `${number}%`;
                  const barColor =
                    ratio >= 1
                      ? colors.liabilityPrimary
                      : ratio >= 0.8
                      ? '#D97706'
                      : colors.assetPrimary;
                  const statusLabel =
                    ratio >= 1
                      ? `Over by ${formatCurrency(spent - budget)}`
                      : ratio >= 0.8
                      ? `${formatCurrency(budget - spent)} left`
                      : `${formatCurrency(budget - spent)} left`;
                  return (
                    <TouchableOpacity
                      style={[
                        styles.budgetCard,
                        { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      ]}
                      onPress={handleOpenEditGroup}
                      activeOpacity={0.75}
                    >
                      <View style={styles.budgetHeaderRow}>
                        <Text style={[styles.budgetTitle, { color: colors.inkPrimary }]}>
                          🎯 Cycle Budget ({pct}%)
                        </Text>
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          maskText="••••"
                          style={[styles.budgetMeta, { color: barColor }]}
                        >
                          <Text style={[styles.budgetMeta, { color: barColor }]}>
                            {statusLabel}
                          </Text>
                        </PrivacyAmount>
                      </View>
                      <View style={[styles.budgetTrack, { backgroundColor: colors.borderSubtle }]}>
                        <View style={[styles.budgetFill, { width: fillWidth, backgroundColor: barColor }]} />
                      </View>
                      <PrivacyAmount
                        privacyMode={privacyMode}
                        maskText={`${getCurrencySymbol()}•••• spent of ${getCurrencySymbol()}••••`}
                        style={[styles.budgetNumbers, { color: colors.inkSecondary }]}
                      >
                        <Text style={[styles.budgetNumbers, { color: colors.inkSecondary }]}>
                          {`${formatCurrency(spent)} spent of ${formatCurrency(budget)}`}
                        </Text>
                      </PrivacyAmount>
                    </TouchableOpacity>
                  );
                })() : (
                  <TouchableOpacity
                    style={styles.setBudgetPill}
                    onPress={handleOpenEditGroup}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.setBudgetPillText, { color: colors.brandPrimary }]}>
                      + Set Cycle Budget Target
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Primary Action Buttons */}
                <View style={styles.primaryActionRow}>
                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      { backgroundColor: colors.brandPrimary, shadowColor: colors.brandPrimary },
                    ]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('AddGroupExpense', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.addExpenseBtnText}>{t('group.addExpense')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      styles.zeroBtn,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                    ]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('ZeroCycleModal', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.zeroBtnText, { color: colors.inkPrimary }]}>⟳ {t('group.zeroCycle')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Compact Horizontal Quick-Nav Pill Strip */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickPillsRow}
                  style={[styles.quickPillsScroll, { borderTopColor: colors.borderSubtle }]}
                >
                  <TouchableOpacity
                    style={[styles.quickPill, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickPillIcon}>⚖️</Text>
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>Settlements</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#E0F2FE', borderColor: '#7DD3FC' },
                    ]}
                    onPress={() => navigation.navigate('GroupMembers', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <MembersIcon size={14} color={colors.inkSecondary} />
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>
                      {t('group.members')} ({members.length})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' },
                    ]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('CircleAnalytics', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickPillIcon}>📊</Text>
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>{t('group.analytics')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
                    ]}
                    onPress={() => navigation.navigate('MonthlyHistory')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickPillIcon}>📜</Text>
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>Past Cycles</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#FFEDD5', borderColor: '#FDBA74' },
                    ]}
                    onPress={() => navigation.navigate('RecurringExpenses', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <RecurringRepeatIcon size={14} color={colors.inkSecondary} />
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>Recurring</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#FFE4E6', borderColor: '#FDA4AF' },
                    ]}
                    onPress={() => navigation.navigate('CircleRecycleBin', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickPillIcon}>🗑️</Text>
                    <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>Bin</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </View>

            {/* 1.5. SIMPLIFIED SETTLEMENT MATRIX CARD */}
            <View
              style={[
                styles.settlementSummaryCard,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              ]}
            >
              <TouchableOpacity
                style={[styles.settlementCardHeader, { borderBottomColor: colors.borderSubtle }]}
                onPress={() => {
                  if (cycle) {
                    navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                  }
                }}
                activeOpacity={0.7}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.settlementCardTitleRow}>
                    <Text
                      style={[
                        styles.settlementCardTitle,
                        { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold },
                      ]}
                      numberOfLines={1}
                    >
                      ⚖️ Settlements
                    </Text>
                    <View style={[styles.settlementBadge, { backgroundColor: colors.brandTint }]}>
                      <Text style={[styles.settlementBadgeText, { color: colors.brandPrimary }]}>
                        {simplifiedSettlements.length === 0
                          ? '✓ All Settled'
                          : `${simplifiedSettlements.length} transfer${simplifiedSettlements.length === 1 ? '' : 's'}`}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.settlementCardSub, { color: colors.inkSecondary }]}>
                    Simplified who pays whom in this circle
                  </Text>
                </View>
                <Text style={[styles.settlementChevron, { color: colors.inkTertiary }]}>›</Text>
              </TouchableOpacity>

              {simplifiedSettlements.length === 0 ? (
                <View style={styles.settlementEmptyBox}>
                  <Text style={[styles.settlementEmptyText, { color: colors.assetPrimary }]}>
                    {language === 'hinglish' ? 'Sabhi Kharche Barabar' : 'All expenses settled'}
                  </Text>
                  <Text style={[styles.settlementEmptySubText, { color: colors.inkSecondary }]}>
                    {isHinglish ? 'Sabhi hisaab barabar' : 'Everyone is squared up'}
                  </Text>
                </View>
              ) : (
                <View style={{ marginTop: 10, gap: 8 }}>
                  <ScrollView
                    style={simplifiedSettlements.length > 3 ? { maxHeight: 215 } : undefined}
                    contentContainerStyle={{ gap: 8 }}
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={simplifiedSettlements.length > 3}
                  >
                    {simplifiedSettlements.map((item, sIdx) => (
                      <View
                        key={`dash_settle_${sIdx}`}
                        style={[
                          styles.settlementItemRow,
                          { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                        ]}
                      >
                        <View
                          style={[
                            styles.settlementDot,
                            item.isUserFrom
                              ? { backgroundColor: colors.liabilityPrimary }
                              : item.isUserTo
                              ? { backgroundColor: colors.assetPrimary }
                              : { backgroundColor: colors.inkTertiary },
                          ]}
                        />
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text
                            style={[
                              styles.settlementMainText,
                              { color: colors.inkPrimary },
                              (item.isUserFrom || item.isUserTo) && styles.settlementMainTextBold,
                            ]}
                            numberOfLines={1}
                          >
                            {item.text}
                          </Text>
                          <Text
                            style={[styles.settlementHinglishText, { color: colors.inkSecondary }]}
                            numberOfLines={1}
                          >
                            {item.hinglish}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.settlementAmountPill,
                            item.isUserFrom
                              ? { backgroundColor: colors.liabilityBg }
                              : item.isUserTo
                              ? { backgroundColor: colors.assetBg }
                              : { backgroundColor: colors.surface1 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.settlementAmountVal,
                              item.isUserFrom
                                ? { color: colors.liabilityPrimary }
                                : item.isUserTo
                                ? { color: colors.assetPrimary }
                                : { color: colors.inkSecondary },
                            ]}
                          >
                            {formatCurrency(item.amountRupees)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </ScrollView>

                  <TouchableOpacity
                    style={styles.settlementScrollHint}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.settlementScrollHintText, { color: colors.brandPrimary }]}>
                      {simplifiedSettlements.length > 3
                        ? `View all ${simplifiedSettlements.length} transfers & share →`
                        : 'Open Settlement Matrix & Share →'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeader, { color: colors.inkTertiary }]}>{t('group.cycleExpenses')}</Text>
              <View
                style={[
                  styles.countBadge,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                ]}
              >
                <Text style={[styles.countBadgeText, { color: colors.inkSecondary }]}>
                  {sortedExpenses.length} {t('group.logged')}
                </Text>
              </View>
            </View>
            <LedgerQuickFilterBar
              dateFilter={quickDateFilter}
              paymentFilter={quickPaymentFilter}
              onChangeDateFilter={setQuickDateFilter}
              onChangePaymentFilter={setQuickPaymentFilter}
            />
          </>
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            ]}
          >
            <BankCapitalAnimation size={128} style={styles.emptyAnimation} />
            <Text style={[styles.emptyTitle, { color: colors.inkPrimary }]}>
              No Expenses in this Cycle
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.inkSecondary }]}>
              Log meals, travel, rent, or party supplies. All member balances calculate automatically.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const payerName = getMemberDisplayName(item.payerProfileId);
          const isUserPayer = payerName === 'You';

          const itemDateKey = getLocalDateGroupKey(item.expenseDate);
          const prevDateKey =
            index > 0
              ? getLocalDateGroupKey(sortedExpenses[index - 1]?.expenseDate)
              : null;
          const isNewDateGroup = index === 0 || itemDateKey !== prevDateKey;

          return (
            <View>
              {isNewDateGroup && (
                <View style={styles.expenseDateDivider}>
                  <View style={[styles.expenseDateLine, { backgroundColor: colors.borderSubtle }]} />
                  <View
                    style={[
                      styles.expenseDateBadge,
                      { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <Text style={[styles.expenseDateBadgeText, { color: colors.inkSecondary }]}>
                      {formatDateGroupHeader(item.expenseDate)}
                    </Text>
                  </View>
                  <View style={[styles.expenseDateLine, { backgroundColor: colors.borderSubtle }]} />
                </View>
              )}
              <BidirectionalSwipeRow
                leftActions={[
                  {
                    key: 'edit',
                    label: 'Edit',
                    icon: <EditPencilIcon size={18} color={colors.brandPrimary} />,
                    color: colors.brandPrimary,
                    bgColor: colors.brandTint,
                    onPress: () => navigation.navigate('ExpenseDetail', { expenseId: item.id }),
                  },
                ]}
                rightActions={[
                  {
                    key: 'delete',
                    label: 'Bin',
                    icon: <TrashActionIcon size={18} color={colors.liabilityPrimary} />,
                    color: colors.liabilityPrimary,
                    bgColor: colors.liabilityBg,
                    onPress: () => handleSwipeDeleteExpense(item),
                  },
                ]}
              >
              <TouchableOpacity
                style={[
                  styles.expenseRow,
                  {
                    backgroundColor: colors.surface1,
                    borderColor: colors.borderSubtle,
                    borderLeftColor: isUserPayer ? colors.assetPrimary : colors.brandPrimary,
                  },
                ]}
                onPress={() => navigation.navigate('ExpenseDetail', { expenseId: item.id })}
                activeOpacity={0.7}
              >
              <AvatarBadge
                name={payerName === 'You' ? (profile?.displayName || 'You') : payerName}
                size={40}
                borderRadius={20}
                isDarkMode={isDarkMode}
                style={{ marginRight: 12 }}
              />

              <View style={styles.expenseDetails}>
                {(() => {
                  const parsedDesc = extractPaymentAppFromNote(item.description);
                  return (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {parsedDesc.paymentApp ? (
                        <PaymentAppIcon id={parsedDesc.paymentApp} size={16} />
                      ) : null}
                      <Text
                        style={[
                          styles.expenseDesc,
                          { color: colors.inkPrimary, fontFamily: theme.typography.fonts.bodyBold, flex: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {parsedDesc.cleanText || item.description}
                      </Text>
                    </View>
                  );
                })()}
                <View style={styles.expenseMetaRow}>
                  <Text
                    style={[
                      styles.payerTag,
                      { color: isUserPayer ? colors.assetPrimary : colors.brandPrimary },
                    ]}
                  >
                    {isUserPayer ? 'Paid by You' : `Paid by ${payerName}`}
                  </Text>
                  <Text style={[styles.expenseDateText, { color: colors.inkTertiary }]}>
                    · {new Date(item.expenseDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
                {item.shopBusinessName ? (
                  <Text style={[styles.expenseShop, { color: colors.inkSecondary }]} numberOfLines={1}>
                    📍 {item.shopBusinessName}
                  </Text>
                ) : null}
              </View>

              <View style={styles.expenseAmountCol}>
                <PrivacyAmount privacyMode={privacyMode} style={[styles.expenseAmount, { color: colors.inkPrimary }]}>
                  <Text style={[styles.expenseAmount, { color: colors.inkPrimary }]}>
                    {formatCurrency(item.totalAmount)}
                  </Text>
                </PrivacyAmount>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.splitTypeBadge,
                      item.splitType === 'custom'
                        ? styles.splitBadgeCustom
                        : item.splitType === 'percentage'
                        ? styles.splitBadgePercent
                        : { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.splitTypeText,
                        item.splitType === 'custom'
                          ? styles.splitTextCustom
                          : item.splitType === 'percentage'
                          ? styles.splitTextPercent
                          : { color: colors.brandPrimary },
                      ]}
                    >
                      {item.splitType === 'custom'
                        ? 'Custom'
                        : item.splitType === 'percentage'
                        ? '% Split'
                        : 'Equal'}
                    </Text>
                  </View>
                  {item.isEdited && (
                    <TouchableOpacity
                      style={[styles.editedTag, { marginLeft: 'auto' }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleShowEdits(item);
                      }}
                      activeOpacity={0.6}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={[styles.editedTagText, { color: colors.inkTertiary }]}>Edited</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <Text style={styles.expenseChevron}>›</Text>
            </TouchableOpacity>
            </BidirectionalSwipeRow>
          </View>
          );
        }}
      />
      {/* Expense Edit History Modal */}
      <Modal
        visible={showEditsModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditsModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.modalCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Expense Edit History</Text>
                <Text style={[styles.modalSubtitle, { color: colors.inkSecondary }]}>Showing last 2 edits (NOW vs PREV comparison)</Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => setShowEditsModal(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.modalCloseText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {loadingEdits ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} style={{ marginVertical: 20 }} />
            ) : selectedExpenseForEdits ? (
              <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
                <EditHistoryTable
                  edits={selectedExpenseEdits}
                  currentTx={{
                    amount: selectedExpenseForEdits.totalAmount,
                    expenseDate: selectedExpenseForEdits.expenseDate,
                    description: selectedExpenseForEdits.description,
                  }}
                />
              </ScrollView>
            ) : null}

            <TouchableOpacity
              style={[styles.modalDoneBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={() => setShowEditsModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.modalDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 6. EDIT GROUP DETAILS MODAL (NAME, CATEGORY, DESCRIPTION) */}
      <Modal
        visible={showEditGroupModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditGroupModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View
            style={[
              styles.editGroupModalCard,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Edit Group Details</Text>
                <Text style={[styles.modalSubtitle, { color: colors.inkSecondary }]}>
                  Change name, category, and description
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => setShowEditGroupModal(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.modalCloseText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {/* Group Name */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={[styles.editGroupFieldLabel, { color: colors.inkTertiary }]}>GROUP NAME *</Text>
                <TextInput
                  style={[
                    styles.editGroupInput,
                    {
                      backgroundColor: colors.surface2,
                      borderColor: colors.borderSubtle,
                      color: colors.inkPrimary,
                    },
                  ]}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="e.g. Goa Trip 2026, Flat 402"
                  placeholderTextColor={colors.inkTertiary}
                />
              </View>

              {/* Category */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={[styles.editGroupFieldLabel, { color: colors.inkTertiary }]}>CATEGORY</Text>
                <View style={styles.editCategoryGrid}>
                  {CATEGORIES.map((cat) => {
                    const isSelected = editCategory === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        style={[
                          styles.editCategoryCard,
                          {
                            backgroundColor: isSelected ? colors.brandTint : colors.surface2,
                            borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                          },
                        ]}
                        onPress={() => setEditCategory(cat.key)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.editCategoryIcon}>{cat.icon}</Text>
                        <Text
                          style={[
                            styles.editCategoryText,
                            { color: isSelected ? colors.brandPrimary : colors.inkSecondary },
                            isSelected && styles.editCategoryTextSelected,
                          ]}
                        >
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Description */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={[styles.editGroupFieldLabel, { color: colors.inkTertiary }]}>
                  DESCRIPTION / NOTES
                </Text>
                <TextInput
                  style={[
                    styles.editGroupTextArea,
                    {
                      backgroundColor: colors.surface2,
                      borderColor: colors.borderSubtle,
                      color: colors.inkPrimary,
                    },
                  ]}
                  value={editDescription}
                  onChangeText={setEditDescription}
                  placeholder="Add trip itinerary, apartment rules, or purpose..."
                  placeholderTextColor={colors.inkTertiary}
                  multiline={true}
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>

              {/* Cycle Budget Target */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={[styles.editGroupFieldLabel, { color: colors.inkTertiary }]}>
                  CYCLE BUDGET TARGET ({getCurrencySymbol()})
                </Text>
                <TextInput
                  style={[
                    styles.editGroupInput,
                    {
                      backgroundColor: colors.surface2,
                      borderColor: colors.borderSubtle,
                      color: colors.inkPrimary,
                    },
                  ]}
                  value={editCycleBudgetStr}
                  onChangeText={(val) => setEditCycleBudgetStr(val.replace(/[^0-9.]/g, ''))}
                  placeholder="e.g. 25000 (leave blank to remove)"
                  placeholderTextColor={colors.inkTertiary}
                  keyboardType="numeric"
                />
              </View>
            </ScrollView>

            <View style={styles.editGroupBtnRow}>
              <TouchableOpacity
                style={[
                  styles.editGroupCancelBtn,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                ]}
                onPress={() => setShowEditGroupModal(false)}
                disabled={isSavingGroup}
                activeOpacity={0.7}
              >
                <Text style={[styles.editGroupCancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.editGroupSaveBtn,
                  { backgroundColor: colors.brandPrimary },
                  (!editTitle.trim() || isSavingGroup) && styles.editGroupSaveBtnDisabled,
                ]}
                onPress={handleSaveGroup}
                disabled={!editTitle.trim() || isSavingGroup}
                activeOpacity={0.7}
              >
                {isSavingGroup ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.editGroupSaveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 7. SHARE CIRCLE STATEMENT MODAL (WhatsApp, Telegram & Organized PDF) */}
      <ShareCircleStatementModal
        visible={showShareModal}
        group={group}
        cycle={cycle}
        expenses={expenses}
        members={members}
        participants={participants || []}
        settlementEngine={engineMode}
        ownerName={profile?.displayName}
        showFormatSelector={false}
        onClose={() => setShowShareModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flatList: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  // 1. Hero Group Card
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  heroContent: {
    padding: 18,
    zIndex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleTextCol: {
    flex: 1,
    marginRight: 8,
  },
  groupTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  groupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editGroupChip: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerShareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  memberSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  categoryInlinePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  memberSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  activeCycleGreen: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  categorySubRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  groupDescriptionText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    lineHeight: 16,
    fontWeight: '500',
  },
  metricsBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 10,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#CBD5E1',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 1,
  },
  metricHinglish: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.2,
    color: '#0F172A',
  },
  settlementSummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  settlementCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  settlementCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settlementCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  settlementBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  settlementBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#4F46E5',
  },
  settlementCardSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  settlementChevron: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: 'bold',
  },
  settlementEmptyBox: {
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  settlementEmptyText: {
    fontSize: 13.5,
    color: '#059669',
    fontWeight: '700',
    textAlign: 'center',
  },
  settlementEmptySubText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  settlementScrollView: {
    maxHeight: 128, // Exactly 2 transfers visible at a time; rest accessed by scrolling inside
  },
  settlementList: {
    paddingVertical: 2,
    gap: 8,
  },
  settlementScrollHint: {
    marginTop: 8,
    alignItems: 'center',
    paddingVertical: 2,
  },
  settlementScrollHintText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
    letterSpacing: 0.2,
  },
  settlementItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  settlementDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 10,
  },
  settlementDotPay: {
    backgroundColor: '#DC2626',
  },
  settlementDotGet: {
    backgroundColor: '#059669',
  },
  settlementDotPeer: {
    backgroundColor: '#64748B',
  },
  settlementMainText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  settlementMainTextBold: {
    fontWeight: '800',
  },
  settlementHinglishText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  settlementAmountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  settlementPillPay: {
    backgroundColor: '#FEE2E2',
  },
  settlementPillGet: {
    backgroundColor: '#D1FAE5',
  },
  settlementPillPeer: {
    backgroundColor: '#F1F5F9',
  },
  settlementAmountVal: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  standingBadge: {
    backgroundColor: '#FEF9C3',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE047',
    marginBottom: 12,
  },
  standingSummaryText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#854D0E',
    textAlign: 'center',
  },
  primaryActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  actionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  addExpenseBtn: {
    backgroundColor: '#4F46E5',
    shadowColor: '#4F46E5',
  },
  addExpenseBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  zeroBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: 'transparent',
    elevation: 0,
  },
  zeroBtnText: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '700',
  },
  quickPillsScroll: {
    borderTopWidth: 1,
    paddingTop: 12,
  },
  quickPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  quickPill: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  quickPillIcon: {
    fontSize: 13.5,
  },
  quickPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  quickLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
  },
  quickLink: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickLinkWide: {
    flex: 1,
  },
  quickLinkIcon: {
    fontSize: 16,
    marginBottom: 3,
  },
  quickLinkSvgWrap: {
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  quickLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },

  // Section Header
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionHeader: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#64748B',
  },
  countBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },

  // Empty State
  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    marginTop: 8,
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  emptyAnimation: {
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },

  // Expense List Rows
  expenseDateDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 10,
    gap: 8,
  },
  expenseDateLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  expenseDateBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expenseDateBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  expenseRowUserPayer: {
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
    borderColor: '#E2E8F0',
  },
  expenseRowOtherPayer: {
    borderLeftWidth: 4,
    borderLeftColor: '#3B82F6',
    borderColor: '#E2E8F0',
  },
  expenseIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  expenseIconUserPayer: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
  },
  expenseIconOtherPayer: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  expenseEmoji: {
    fontSize: 20,
  },
  expenseDetails: {
    flex: 1,
    marginRight: 8,
  },
  expenseDesc: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  expenseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
  },
  payerTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  payerTagYou: {
    color: '#059669',
  },
  payerTagOther: {
    color: '#2563EB',
  },
  expenseDateText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  expenseShop: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '600',
  },
  expenseAmountCol: {
    alignItems: 'flex-end',
    marginRight: 4,
  },
  expenseAmount: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  splitTypeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
    borderWidth: 1,
  },
  splitBadgeEqual: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  splitBadgeCustom: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  splitBadgePercent: {
    backgroundColor: '#F3E8FF',
    borderColor: '#E9D5FF',
  },
  splitTypeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  splitTextEqual: {
    color: '#4338CA',
  },
  splitTextCustom: {
    color: '#B45309',
  },
  splitTextPercent: {
    color: '#7E22CE',
  },
  expenseChevron: {
    fontSize: 18,
    fontWeight: '700',
    color: '#94A3B8',
    marginLeft: 2,
  },

  textGet: {
    color: '#059669',
  },
  textPay: {
    color: '#DC2626',
  },
  textSettled: {
    color: '#0F172A',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  editedTag: {
    paddingHorizontal: 2,
    paddingVertical: 1,
  },
  editedTagText: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  modalScroll: {
    marginBottom: 16,
  },
  modalDoneBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalDoneText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  editGroupModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '90%',
  },
  editGroupFieldGroup: {
    marginBottom: 16,
  },
  editGroupFieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  editGroupInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '600',
  },
  editCategoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  editCategoryCard: {
    width: '31%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  editCategoryCardSelected: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  editCategoryIcon: {
    fontSize: 20,
    marginBottom: 4,
  },
  editCategoryText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  editCategoryTextSelected: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  editGroupTextArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    minHeight: 80,
  },
  editGroupBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  editGroupCancelBtn: {
    flex: 1,
    height: 44,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editGroupCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  editGroupSaveBtn: {
    flex: 1.5,
    height: 44,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editGroupSaveBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  editGroupSaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  budgetCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  budgetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  budgetTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  budgetMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  budgetTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6,
  },
  budgetFill: {
    height: '100%',
    borderRadius: 4,
  },
  budgetNumbers: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  setBudgetPill: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    marginBottom: 12,
  },
  setBudgetPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
