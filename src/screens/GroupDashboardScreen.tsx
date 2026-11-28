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
import { formatCurrency } from '../utils/money';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { EditHistoryTable } from '../components/EditHistoryTable';
import { GroupExpense, ExpenseEdit, GroupCategory } from '../types/index';
import { SettlementEngine } from '../services/SettlementEngine';
import { MagicNotificationToast, MagicNotificationItem } from '../components/MagicNotification';
import { dataEventHub } from '../core/DataEventHub';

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
  const { profile, app } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 8);

  const [selectedExpenseEdits, setSelectedExpenseEdits] = useState<ExpenseEdit[]>([]);
  const [selectedExpenseForEdits, setSelectedExpenseForEdits] = useState<GroupExpense | null>(null);
  const [showEditsModal, setShowEditsModal] = useState(false);
  const [loadingEdits, setLoadingEdits] = useState(false);

  // Edit group details state (name, category, description)
  const [showEditGroupModal, setShowEditGroupModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<GroupCategory>('other');
  const [editDescription, setEditDescription] = useState('');
  const [isSavingGroup, setIsSavingGroup] = useState(false);

  // Magic UI Animated Notification toast
  const [magicToast, setMagicToast] = useState<MagicNotificationItem | null>(null);

  React.useEffect(() => {
    const unsub = dataEventHub.on('transaction:added_toast', (payload) => {
      setMagicToast({
        name: payload.name,
        description: payload.description,
        icon: payload.icon,
        color: payload.color,
        time: payload.time || 'Just now',
      });
    });
    return unsub;
  }, []);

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

  const { group, cycle, members, expenses, participants, balances, isLoading, isRefreshing, reload } =
    useGroupWorkspace(groupId);

  const handleOpenEditGroup = () => {
    if (!group) return;
    setEditTitle(group.title || '');
    setEditCategory(group.category || 'other');
    setEditDescription(group.description || '');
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
      let instructions: any[] = [];
      if (engineMode === 'classic') {
        instructions = SettlementEngine.calculateClassicSettlements(expenses, participants || []);
      } else if (balances?.memberList && balances.memberList.length > 0) {
        instructions = SettlementEngine.calculateSettlementInstructions(balances.memberList);
      }

      return instructions.map((item) => {
        const fromName = getMemberDisplayName(item.fromProfileId);
        const toName = getMemberDisplayName(item.toProfileId);
        const isUserFrom = fromName === 'You';
        const isUserTo = toName === 'You';

        let text = '';
        let hinglish = '';

        if (isUserFrom) {
          text = `You will pay ₹${item.amountRupees} to ${toName}`;
          hinglish = `Aapne ${toName} ko ₹${item.amountRupees} dene hain`;
        } else if (isUserTo) {
          text = `${fromName} will pay ₹${item.amountRupees} to you`;
          hinglish = `${fromName} aapko ₹${item.amountRupees} dega`;
        } else {
          text = `${fromName} will pay ₹${item.amountRupees} to ${toName}`;
          hinglish = `${fromName} ${toName} ko ₹${item.amountRupees} dega`;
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
    return [...expenses].sort((a, b) => {
      const dateDiff = new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [expenses]);

  if (isLoading && !isRefreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  if (!group) {
    return (
      <View style={styles.container}>
        <EmptyStateView
          title="Group Not Found"
          description="This Group may have been removed or does not exist."
          actionLabel="Go Back"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  const userStanding = profile && balances?.memberBalances ? balances.memberBalances.get(profile.id) : null;

  return (
    <View style={styles.container}>
      <OfflineBanner />

      <MagicNotificationToast
        item={magicToast}
        visible={Boolean(magicToast)}
        onDismiss={() => setMagicToast(null)}
      />

      <FlatList
        style={styles.flatList}
        data={sortedExpenses}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            {/* 1. HERO GROUP CARD */}
            <View style={styles.heroCard}>
              <DecorativeCorner variant="brand" size={90} opacity={0.25} position="top-right" />

              <View style={styles.heroContent}>
                <View style={styles.titleRow}>
                  <TouchableOpacity
                    style={styles.titleTextCol}
                    onPress={handleOpenEditGroup}
                    activeOpacity={0.7}
                  >
                    <View style={styles.groupTitleRow}>
                      <Text style={styles.groupTitle} numberOfLines={1}>
                        {group.title}
                      </Text>
                      <View style={styles.editGroupChip}>
                        <Text style={styles.editGroupChipText}>✏️</Text>
                      </View>
                    </View>
                    <View style={styles.memberSubRow}>
                      <Text style={styles.memberSub}>
                        {members.length} {members.length === 1 ? 'member' : 'members'} •{' '}
                      </Text>
                      <Text style={styles.activeCycleGreen}>
                        {cycle?.cycleTitle || 'Cycle #1'}
                      </Text>
                    </View>
                    {group.category ? (
                      <View style={styles.categorySubRow}>
                        <Text style={styles.categoryBadgeText}>
                          {CATEGORIES.find((c) => c.key === group.category)?.icon || '✨'}{' '}
                          {CATEGORIES.find((c) => c.key === group.category)?.label || group.category}
                        </Text>
                      </View>
                    ) : null}
                    {group.description ? (
                      <Text style={styles.groupDescriptionText} numberOfLines={2}>
                        📝 {group.description}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                </View>

                {/* Financial Breakdown Grid */}
                <View style={styles.metricsBox}>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>TOTAL SPENT</Text>
                    <Text style={styles.metricHinglish}>Kul Kharcha</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(cycle?.totalSpending || 0)}
                    </Text>
                  </View>

                  <View style={styles.metricDivider} />

                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>
                      {userStanding && userStanding.netBalanceRupees > 0
                        ? 'YOU GET'
                        : userStanding && userStanding.netBalanceRupees < 0
                        ? 'YOU GAVE'
                        : 'SETTLED'}
                    </Text>
                    <Text style={styles.metricHinglish}>
                      {userStanding && userStanding.netBalanceRupees > 0
                        ? 'Aapko Milega'
                        : userStanding && userStanding.netBalanceRupees < 0
                        ? 'Aapne Dena Hai'
                        : 'Hisaab Barabar'}
                    </Text>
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
                        : '₹0.00'}
                    </Text>
                  </View>
                </View>

                {/* Primary Action Buttons */}
                <View style={styles.primaryActionRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.addExpenseBtn]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('AddGroupExpense', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.addExpenseBtnText}>+ ADD EXPENSE</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.zeroBtn]}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('ZeroCycleModal', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.zeroBtnText}>⟳ ZERO CYCLE</Text>
                  </TouchableOpacity>
                </View>

                {/* Quick Link Navigation Tiles — Balanced 2-tier Grid */}
                <View style={styles.quickLinksRow}>
                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>⚖️</Text>
                    <Text style={styles.quickLinkText}>Settlements</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => navigation.navigate('GroupMembers', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>👥</Text>
                    <Text style={styles.quickLinkText}>Members ({members.length})</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => {
                      if (cycle) {
                        navigation.navigate('CircleAnalytics', { groupId: group.id, cycleId: cycle.id });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>📊</Text>
                    <Text style={styles.quickLinkText}>Analytics & PDF</Text>
                  </TouchableOpacity>
                </View>

                {/* Utility shortcuts: Past Cycles, Recurring Bills & Recycle Bin */}
                <View style={[styles.quickLinksRow, { marginTop: 8 }]}>
                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => navigation.navigate('MonthlyHistory')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>📜</Text>
                    <Text style={styles.quickLinkText}>Past Cycles</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => navigation.navigate('RecurringExpenses', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>🔄</Text>
                    <Text style={styles.quickLinkText}>Recurring</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickLink}
                    onPress={() => navigation.navigate('CircleRecycleBin', { groupId: group.id })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickLinkIcon}>🗑️</Text>
                    <Text style={styles.quickLinkText}>Recycle Bin</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* 1.5. SIMPLIFIED SETTLEMENT MATRIX CARD */}
            <View style={styles.settlementSummaryCard}>
              <TouchableOpacity
                style={styles.settlementCardHeader}
                onPress={() => {
                  if (cycle) {
                    navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                  }
                }}
                activeOpacity={0.7}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.settlementCardTitleRow}>
                    <Text style={styles.settlementCardTitle}>⚖️ Settlements (Hisaab-Kitab)</Text>
                    <View style={styles.settlementBadge}>
                      <Text style={styles.settlementBadgeText}>
                        {simplifiedSettlements.length === 0
                          ? '✓ All Settled'
                          : `${simplifiedSettlements.length} transfer${simplifiedSettlements.length === 1 ? '' : 's'}`}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.settlementCardSub}>
                    Simplified who pays whom in this circle
                  </Text>
                </View>
                <Text style={styles.settlementChevron}>➔</Text>
              </TouchableOpacity>

              {simplifiedSettlements.length === 0 ? (
                <View style={styles.settlementEmptyBox}>
                  <Text style={styles.settlementEmptyText}>
                    ✨ Sabhi hisaab barabar hai! No payments needed right now.
                  </Text>
                </View>
              ) : (
                <View style={{ marginTop: 8 }}>
                  <ScrollView
                    style={simplifiedSettlements.length > 2 ? styles.settlementScrollView : undefined}
                    contentContainerStyle={styles.settlementList}
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={simplifiedSettlements.length > 2}
                  >
                    {simplifiedSettlements.map((item, sIdx) => (
                      <View key={`dash_settle_${sIdx}`} style={styles.settlementItemRow}>
                        <View
                          style={[
                            styles.settlementDot,
                            item.isUserFrom
                              ? styles.settlementDotPay
                              : item.isUserTo
                              ? styles.settlementDotGet
                              : styles.settlementDotPeer,
                          ]}
                        />
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text
                            style={[
                              styles.settlementMainText,
                              (item.isUserFrom || item.isUserTo) && styles.settlementMainTextBold,
                            ]}
                          >
                            {item.text}
                          </Text>
                          <Text style={styles.settlementHinglishText}>
                            👉 {item.hinglish}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.settlementAmountPill,
                            item.isUserFrom
                              ? styles.settlementPillPay
                              : item.isUserTo
                              ? styles.settlementPillGet
                              : styles.settlementPillPeer,
                          ]}
                        >
                          <Text
                            style={[
                              styles.settlementAmountVal,
                              item.isUserFrom
                                ? styles.textPay
                                : item.isUserTo
                                ? styles.textGet
                                : styles.textSettled,
                            ]}
                          >
                            ₹{item.amountRupees}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                  {simplifiedSettlements.length > 2 && (
                    <TouchableOpacity
                      style={styles.settlementScrollHint}
                      onPress={() => {
                        if (cycle) {
                          navigation.navigate('WhoOwesWhom', { groupId: group.id, cycleId: cycle.id });
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.settlementScrollHintText}>
                        ↕ Showing 2 of {simplifiedSettlements.length} • Scroll or tap for details ➔
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>CYCLE EXPENSES</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{expenses.length} logged</Text>
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>🧾</Text>
            <Text style={styles.emptyTitle}>No Expenses in this Cycle</Text>
            <Text style={styles.emptySubtitle}>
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
                  <View style={styles.expenseDateLine} />
                  <View style={styles.expenseDateBadge}>
                    <Text style={styles.expenseDateBadgeText}>{formatDateGroupHeader(item.expenseDate)}</Text>
                  </View>
                  <View style={styles.expenseDateLine} />
                </View>
              )}
              <TouchableOpacity
                style={[
                  styles.expenseRow,
                  isUserPayer ? styles.expenseRowUserPayer : styles.expenseRowOtherPayer,
                ]}
                onPress={() => navigation.navigate('ExpenseDetail', { expenseId: item.id })}
                activeOpacity={0.7}
              >
              <View
                style={[
                  styles.expenseIconWrapper,
                  isUserPayer ? styles.expenseIconUserPayer : styles.expenseIconOtherPayer,
                ]}
              >
                <Text style={styles.expenseEmoji}>{isUserPayer ? '💳' : '🧾'}</Text>
              </View>

              <View style={styles.expenseDetails}>
                <Text style={styles.expenseDesc} numberOfLines={1}>
                  {item.description}
                </Text>
                <View style={styles.expenseMetaRow}>
                  <Text style={[styles.payerTag, isUserPayer ? styles.payerTagYou : styles.payerTagOther]}>
                    {isUserPayer ? 'Paid by You' : `Paid by ${payerName}`}
                  </Text>
                  <Text style={styles.expenseDateText}>
                    • {formatDateTime(item.expenseDate)}
                  </Text>
                </View>
                {item.shopBusinessName ? (
                  <Text style={styles.expenseShop}>📍 {item.shopBusinessName}</Text>
                ) : null}
              </View>

              <View style={styles.expenseAmountCol}>
                <Text style={styles.expenseAmount}>{formatCurrency(item.totalAmount)}</Text>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.splitTypeBadge,
                      item.splitType === 'custom'
                        ? styles.splitBadgeCustom
                        : item.splitType === 'percentage'
                        ? styles.splitBadgePercent
                        : styles.splitBadgeEqual,
                    ]}
                  >
                    <Text
                      style={[
                        styles.splitTypeText,
                        item.splitType === 'custom'
                          ? styles.splitTextCustom
                          : item.splitType === 'percentage'
                          ? styles.splitTextPercent
                          : styles.splitTextEqual,
                      ]}
                    >
                      {item.splitType === 'custom'
                        ? 'CUSTOM (₹)'
                        : item.splitType === 'percentage'
                        ? 'PERCENT (%)'
                        : 'EQUAL (=)'}
                    </Text>
                  </View>
                  {item.isEdited && (
                    <TouchableOpacity
                      style={styles.editedTag}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleShowEdits(item);
                      }}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.editedTagText}>Edited ℹ️</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <Text style={styles.expenseChevron}>›</Text>
            </TouchableOpacity>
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
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Expense Edit History</Text>
                <Text style={styles.modalSubtitle}>Showing last 2 edits (NOW vs PREV comparison)</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowEditsModal(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {loadingEdits ? (
              <ActivityIndicator size="small" color="#4F46E5" style={{ marginVertical: 20 }} />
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
              style={styles.modalDoneBtn}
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
        <View style={styles.modalOverlay}>
          <View style={styles.editGroupModalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Edit Group Details</Text>
                <Text style={styles.modalSubtitle}>Change name, category, and description</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowEditGroupModal(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {/* Group Name */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={styles.editGroupFieldLabel}>GROUP NAME *</Text>
                <TextInput
                  style={styles.editGroupInput}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="e.g. Goa Trip 2026, Flat 402"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Category */}
              <View style={styles.editGroupFieldGroup}>
                <Text style={styles.editGroupFieldLabel}>CATEGORY</Text>
                <View style={styles.editCategoryGrid}>
                  {CATEGORIES.map((cat) => {
                    const isSelected = editCategory === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        style={[
                          styles.editCategoryCard,
                          isSelected && styles.editCategoryCardSelected,
                        ]}
                        onPress={() => setEditCategory(cat.key)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.editCategoryIcon}>{cat.icon}</Text>
                        <Text
                          style={[
                            styles.editCategoryText,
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
                <Text style={styles.editGroupFieldLabel}>DESCRIPTION / NOTES (OPTIONAL)</Text>
                <TextInput
                  style={styles.editGroupTextArea}
                  value={editDescription}
                  onChangeText={setEditDescription}
                  placeholder="Add trip itinerary, apartment rules, or purpose..."
                  placeholderTextColor="#94A3B8"
                  multiline={true}
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>
            </ScrollView>

            <View style={styles.editGroupBtnRow}>
              <TouchableOpacity
                style={styles.editGroupCancelBtn}
                onPress={() => setShowEditGroupModal(false)}
                disabled={isSavingGroup}
                activeOpacity={0.7}
              >
                <Text style={styles.editGroupCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.editGroupSaveBtn,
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
    marginLeft: 4,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editGroupChipText: {
    fontSize: 16,
  },
  memberSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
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
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignSelf: 'flex-start',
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
  },
  settlementEmptyText: {
    fontSize: 12.5,
    color: '#059669',
    fontWeight: '700',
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
    backgroundColor: '#0F172A',
    shadowColor: '#0F172A',
  },
  zeroBtnText: {
    color: '#FBBF24',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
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
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  editedTagText: {
    color: '#92400E',
    fontSize: 9.5,
    fontWeight: '800',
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
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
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
    borderRadius: 12,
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
});
