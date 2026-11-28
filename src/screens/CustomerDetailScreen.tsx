/**
 * KhataCircle — Customer Ledger Detail Screen
 * Features distinct visual hierarchy:
 * 1. Clean Identity Header (avatar, name, metadata pill badges)
 * 2. Hero Balance Card (dominant visual anchor with soft semantic tint & corner SVG geometry)
 * 3. Timeline Transaction History (semantic directional icons, clear date & note, distinct amounts)
 * 4. Pinned Bottom Tactile Action Bar (- You Gave / + You Received)
 * 5. Full vertical scrollability via FlatList
 */

import React, { useState, useMemo, useLayoutEffect } from 'react';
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
  Alert,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCustomerLedger } from '../hooks/useCustomerLedger';
import { formatCurrency, formatPersonalBalance } from '../utils/money';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { ArrowGaveIcon, ArrowReceivedIcon } from '../components/svg/LedgerIcons';
import { useApp } from '../context/AppContext';
import { UpiQrModal } from '../components/UpiQrModal';
import { WavyTicketEdge } from '../components/svg/WavyTicketEdge';
import { EditHistoryTable } from '../components/EditHistoryTable';
import { PersonalTransaction, TransactionEdit } from '../types/index';
import { MagicNotificationToast, MagicNotificationItem } from '../components/MagicNotification';
import { dataEventHub } from '../core/DataEventHub';
import { TransactionFilterModal, FilterState } from '../components/TransactionFilterModal';

type RouteProps = RouteProp<RootStackParamList, 'CustomerDetail'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'CustomerDetail'>;

const CalculatedRowAnimatedBorder: React.FC<{
  isCalculated: boolean;
  children: React.ReactNode;
}> = ({ isCalculated, children }) => {
  const anim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (isCalculated) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: false,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: false,
          }),
        ])
      );
      loop.start();
      return () => {
        loop.stop();
      };
    }
    return undefined;
  }, [isCalculated, anim]);

  if (!isCalculated) {
    return <>{children}</>;
  }

  const borderColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#F59E0B', '#FDE68A'],
  });

  return (
    <Animated.View style={[styles.calculatedCardWrapper, { borderColor }]}>
      {children}
    </Animated.View>
  );
};

export const CustomerDetailScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { customerId } = route.params;
  const { profile, app } = useApp();
  const [showReceiveQrModal, setShowReceiveQrModal] = useState(false);
  const [selectedTxEdits, setSelectedTxEdits] = useState<TransactionEdit[]>([]);
  const [selectedTxForEdits, setSelectedTxForEdits] = useState<PersonalTransaction | null>(null);
  const [showEditsModal, setShowEditsModal] = useState(false);
  const [loadingEdits, setLoadingEdits] = useState(false);

  // Filter state
  const [filterState, setFilterState] = useState<FilterState>({ mode: 'all' });
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [isTogglingCalculatedId, setIsTogglingCalculatedId] = useState<string | null>(null);

  const handleShowEdits = async (tx: PersonalTransaction) => {
    if (!app) return;
    setSelectedTxForEdits(tx);
    setShowEditsModal(true);
    setLoadingEdits(true);
    try {
      const history = await app.transactionRepo.getTransactionEdits(tx.id, 2);
      setSelectedTxEdits(history);
    } catch (err) {
      console.warn('Failed to load transaction edits:', err);
    } finally {
      setLoadingEdits(false);
    }
  };
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);

  // Edit customer details state
  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editShop, setEditShop] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);

  // Magic UI Animated Notification toast
  const [magicToast, setMagicToast] = useState<MagicNotificationItem | null>(null);

  React.useEffect(() => {
    const unsub = dataEventHub.on('transaction:added_toast', (payload) => {
      if (!payload.customerId || payload.customerId === customerId) {
        setMagicToast({
          name: payload.name,
          description: payload.description,
          icon: payload.icon,
          color: payload.color,
          time: payload.time || 'Just now',
        });
      }
    });
    return unsub;
  }, [customerId]);

  const { customer, transactions, isLoading, isRefreshing, reload } = useCustomerLedger(customerId);

  const handleOpenEditCustomer = () => {
    if (!customer) return;
    setEditName(customer.name || '');
    setEditPhone(customer.phoneNumber || '');
    setEditShop(customer.defaultShopName || '');
    setEditNotes(customer.notes || '');
    setShowEditCustomerModal(true);
  };

  const handleSaveCustomer = async () => {
    if (!app || !customer) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      Alert.alert('Required', 'Please enter a customer name.');
      return;
    }

    setIsSavingCustomer(true);
    try {
      await app.customerRepo.updateCustomer(customer.id, {
        name: trimmedName,
        phoneNumber: editPhone.trim(),
        defaultShopName: editShop.trim(),
        notes: editNotes.trim(),
      });
      setShowEditCustomerModal(false);
      await reload();
      Alert.alert('Success', 'Customer details updated successfully.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update customer details';
      Alert.alert('Error', msg);
    } finally {
      setIsSavingCustomer(false);
    }
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: 'Customer Ledger',
      headerRight: undefined,
    });
  }, [navigation]);

  const getLocalDateGroupKey = (isoDate?: string | null): string => {
    if (!isoDate) return '';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const dateDiff = new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    if (filterState.mode === 'all') {
      return sortedTransactions;
    }

    if (filterState.mode === 'prev_calculated') {
      const latestCalcIndex = sortedTransactions.findIndex((t) => t.isCalculated);
      if (latestCalcIndex === -1) {
        return sortedTransactions;
      }
      return sortedTransactions.slice(0, latestCalcIndex);
    }

    if (filterState.mode === 'month' && filterState.selectedMonth) {
      return sortedTransactions.filter((t) =>
        t.transactionDate.startsWith(filterState.selectedMonth!)
      );
    }

    if (filterState.mode === 'date_range' && filterState.startDate && filterState.endDate) {
      return sortedTransactions.filter((t) => {
        const d = (t.transactionDate || '').split('T')[0] || '';
        return Boolean(d && d >= filterState.startDate! && d <= filterState.endDate!);
      });
    }

    return sortedTransactions;
  }, [sortedTransactions, filterState]);

  const handleToggleCalculated = async (tx: PersonalTransaction) => {
    if (!app) return;
    setIsTogglingCalculatedId(tx.id);
    try {
      await app.transactionRepo.toggleCalculatedCheckpoint(tx.id);
      await reload();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update milestone');
    } finally {
      setIsTogglingCalculatedId(null);
    }
  };

  const runningBalancesMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!transactions || transactions.length === 0) return map;

    // Chronological order (oldest first) to compute running balance accurately
    const chronological = [...transactions].sort((a, b) => {
      const dateDiff = new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    let running = 0;
    for (const tx of chronological) {
      if (tx.type === 'gave') {
        running += tx.amount;
      } else {
        running -= tx.amount;
      }
      map.set(tx.id, Math.round(running * 100) / 100);
    }
    return map;
  }, [transactions]);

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

  if (isLoading && !isRefreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  if (!customer) {
    return (
      <View style={styles.container}>
        <EmptyStateView
          title="Customer Not Found"
          description="This customer record could not be found."
          actionLabel="Go Back"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  const formatted = formatPersonalBalance(customer.currentNetBalance);
  const isReceive = formatted.direction === 'receive';
  const isPay = formatted.direction === 'pay';
  const cornerVariant = isReceive ? 'receive' : isPay ? 'pay' : 'neutral';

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
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
        contentContainerStyle={[styles.listContent, { paddingBottom: 85 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            {/* 1. CUSTOMER IDENTITY HEADER (Tap to Edit) */}
            <View style={styles.identityHeader}>
              <TouchableOpacity
                style={styles.identityRow}
                onPress={handleOpenEditCustomer}
                activeOpacity={0.7}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{customer.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.identityInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.customerName}>{customer.name}</Text>
                    <View style={styles.editCustomerChip}>
                      <Text style={styles.editCustomerChipText}>✏️</Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    {customer.defaultShopName ? (
                      <View style={styles.metaBadge}>
                        <Text style={styles.metaBadgeText}>🏪 {customer.defaultShopName}</Text>
                      </View>
                    ) : null}
                    {customer.phoneNumber ? (
                      <View style={styles.metaBadge}>
                        <Text style={styles.metaBadgeText}>📞 {customer.phoneNumber}</Text>
                      </View>
                    ) : null}
                    {customer.notes ? (
                      <View style={styles.metaBadge}>
                        <Text style={styles.metaBadgeText}>📝 {customer.notes}</Text>
                      </View>
                    ) : null}
                    {!customer.defaultShopName && !customer.phoneNumber && !customer.notes && (
                      <View style={styles.metaBadge}>
                        <Text style={styles.metaBadgeText}>👤 Tap to add contact or shop</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            </View>

            {/* 2. HERO BALANCE SECTION (Dominant Anchor with Corner SVG Geometry) */}
            <View
              style={[
                styles.heroCard,
                isReceive
                  ? styles.heroCardReceive
                  : isPay
                  ? styles.heroCardPay
                  : styles.heroCardSettled,
              ]}
            >
              {/* Corner SVG Organic Rings */}
              <DecorativeCorner variant={cornerVariant} size={150} position="top-right" />

              <View style={styles.heroContent}>
                <View style={styles.heroTopRow}>
                  <Text
                    style={[
                      styles.heroSubtitle,
                      isReceive
                        ? styles.textReceiveDark
                        : isPay
                        ? styles.textPayDark
                        : styles.textSettledDark,
                    ]}
                  >
                    {isReceive
                      ? "YOU'LL RECEIVE"
                      : isPay
                      ? "YOU'LL PAY"
                      : 'NET BALANCE'}
                  </Text>
                  <View
                    style={[
                      styles.heroBadge,
                      isReceive
                        ? styles.heroBadgeReceive
                        : isPay
                        ? styles.heroBadgePay
                        : styles.heroBadgeSettled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.heroBadgeText,
                        isReceive
                          ? styles.heroBadgeTextReceive
                          : isPay
                          ? styles.heroBadgeTextPay
                          : styles.heroBadgeTextSettled,
                      ]}
                    >
                      {isReceive ? '● ASSET' : isPay ? '● DUE' : '✓ SETTLED'}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.heroAmount,
                    isReceive
                      ? styles.textReceiveDark
                      : isPay
                      ? styles.textPayDark
                      : styles.textSettledDark,
                  ]}
                >
                  {formatCurrency(formatted.amountRupees)}
                </Text>

                <Text style={styles.heroFootnote}>
                  {isReceive
                    ? 'Customer owes you this balance'
                    : isPay
                    ? 'You owe this balance to customer'
                    : 'All dues and payments are fully settled'}
                </Text>

                {/* Quick Action Navigation Links: Analytics, Recycle Bin & UPI QR */}
                <View style={styles.quickNavRow}>
                  {isReceive && profile?.upiId ? (
                    <TouchableOpacity
                      style={[styles.quickNavBtn, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}
                      onPress={() => setShowReceiveQrModal(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.quickNavText, { color: '#047857' }]}>📱 Receive QR</Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={styles.quickNavBtn}
                    onPress={() => navigation.navigate('CustomerAnalytics', { customerId })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickNavText}>📊 Analytics & PDF</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickNavBtn}
                    onPress={() => navigation.navigate('CustomerRecycleBin', { customerId })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickNavText}>🗑️ Bin</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickNavBtn,
                      filterState.mode !== 'all' && styles.quickNavBtnActive,
                    ]}
                    onPress={() => setShowFilterModal(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.quickNavText,
                        filterState.mode !== 'all' && styles.quickNavTextActive,
                      ]}
                    >
                      🔍 Filter{filterState.mode !== 'all' ? ' • Active' : ''}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* 3. 3-COLUMN TABLE HEADER ARCHITECTURE */}
            <View style={styles.tableHeaderSection}>
              <View style={styles.threeColHeader}>
                <View style={styles.headerCol1}>
                  <Text style={styles.headerCol1Text}>ENTRIES</Text>
                </View>
                <View style={styles.headerCol2}>
                  <Text style={styles.headerCol2Text}>YOU GAVE</Text>
                  <Text style={styles.headerSubtext}>Aapne Diye</Text>
                </View>
                <View style={styles.headerCol3}>
                  <Text style={styles.headerCol3Text}>YOU GOT</Text>
                  <Text style={styles.headerSubtext}>Aapko Mile</Text>
                </View>
              </View>

              {/* Active Filter Indicator Banner */}
              {filterState.mode !== 'all' && (
                <View style={styles.activeFilterBanner}>
                  <View style={styles.activeFilterLeft}>
                    <Text style={styles.activeFilterTitle}>
                      🔍 Filtered:{' '}
                      {filterState.mode === 'prev_calculated'
                        ? 'Entries After Prev Calculated'
                        : filterState.mode === 'month'
                        ? `Month: ${filterState.selectedMonth}`
                        : `Range: ${filterState.startDate} to ${filterState.endDate}`}
                    </Text>
                    <Text style={styles.activeFilterSub}>
                      Showing {filteredTransactions.length} of {sortedTransactions.length} entries
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.clearFilterBtn}
                    onPress={() => setFilterState({ mode: 'all' })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.clearFilterBtnText}>Clear ✕</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📝</Text>
            <Text style={styles.emptyTitle}>
              {filterState.mode !== 'all' ? 'No Matching Entries Found' : 'No Entries Recorded Yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {filterState.mode !== 'all'
                ? 'Try clearing or adjusting your active filter to view more transactions.'
                : 'Tap "AAPNE DIYE ₹" or "AAPKO MILE ₹" below to record the first transaction.'}
            </Text>
            {filterState.mode !== 'all' && (
              <TouchableOpacity
                style={[styles.clearFilterBtn, { marginTop: 12 }]}
                onPress={() => setFilterState({ mode: 'all' })}
              >
                <Text style={styles.clearFilterBtnText}>Reset Filter to All</Text>
              </TouchableOpacity>
            )}
          </View>
        }
        renderItem={({ item, index }) => {
          const isGave = item.type === 'gave';
          const runningBal = runningBalancesMap.get(item.id) ?? 0;
          const isBalPositive = runningBal >= 0;
          const isCalculated = Boolean(item.isCalculated);

          const itemDateKey = getLocalDateGroupKey(item.transactionDate);
          const prevDateKey =
            index > 0
              ? getLocalDateGroupKey(filteredTransactions[index - 1]?.transactionDate)
              : null;
          const isNewDateGroup = index === 0 || itemDateKey !== prevDateKey;

          return (
            <View>
              {isNewDateGroup && (
                <View style={styles.dateGroupBadgeContainer}>
                  <View style={styles.dateDividerLine} />
                  <View style={styles.dateGroupBadge}>
                    <Text style={styles.dateGroupBadgeText}>
                      {formatDateGroupHeader(item.transactionDate)}
                    </Text>
                  </View>
                  <View style={styles.dateDividerLine} />
                </View>
              )}

              <CalculatedRowAnimatedBorder isCalculated={isCalculated}>
                {isCalculated && (
                  <View style={styles.calculatedMilestoneBanner}>
                    <Text style={styles.calculatedMilestoneBannerText}>
                      ⚡ CALCULATED TILL THIS TRANSACTION
                    </Text>
                    <TouchableOpacity
                      style={styles.undoCalculatedTag}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleToggleCalculated(item);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      disabled={isTogglingCalculatedId === item.id}
                    >
                      <Text style={styles.undoCalculatedTagText}>
                        {isTogglingCalculatedId === item.id ? '...' : '↺'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.threeColRowCard,
                    isCalculated && styles.threeColRowCardCalculated,
                  ]}
                  onPress={() => navigation.navigate('TransactionDetail', { transactionId: item.id })}
                  activeOpacity={0.8}
                >
                  {/* Uiverse-inspired Wavy Scalloped SVG */}
                  {isGave ? (
                    <WavyTicketEdge side="left" color={isCalculated ? '#D97706' : '#EF4444'} width={12} />
                  ) : (
                    <WavyTicketEdge side="right" color={isCalculated ? '#D97706' : '#10B981'} width={12} />
                  )}

                  {/* Column 1: Transaction Details (~48% width) */}
                  <View style={[styles.cardCol1, isGave && styles.cardCol1WithLeftWave]}>
                    <Text style={[styles.entryDateTimeText, isCalculated && styles.entryDateTimeTextCalculated]}>
                      {formatDateTime(item.transactionDate)}
                    </Text>

                    <View style={styles.runningBalRow}>
                      <View
                        style={[
                          styles.runningBalBadge,
                          isBalPositive ? styles.runningBalPositive : styles.runningBalNegative,
                          isCalculated && styles.runningBalBadgeCalculated,
                        ]}
                      >
                        <Text
                          style={[
                            styles.runningBalText,
                            isBalPositive ? styles.runningBalTextPositive : styles.runningBalTextNegative,
                            isCalculated && styles.runningBalTextCalculated,
                          ]}
                        >
                          Bal. ₹ {Math.abs(runningBal).toLocaleString('en-IN')}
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

                    <Text
                      style={[
                        styles.entryNoteText,
                        isCalculated && styles.entryNoteTextCalculated,
                      ]}
                      numberOfLines={2}
                    >
                      {item.note || (isGave ? 'Payment Given' : 'Payment Received')}
                    </Text>

                    {item.shopBusinessName ? (
                      <Text style={styles.entryShopText} numberOfLines={1}>
                        🏪 {item.shopBusinessName}
                      </Text>
                    ) : null}
                  </View>

                  {/* Column 2: You Gave (~26% width) */}
                  <View style={[styles.cardCol2, isGave ? styles.colGaveHighlighted : styles.colBlank]}>
                    {isGave ? (
                      <Text style={[styles.amountGaveText, isCalculated && styles.amountCalculatedText]}>
                        ₹ {item.amount.toLocaleString('en-IN')}
                      </Text>
                    ) : null}
                  </View>

                  {/* Column 3: You Got (~26% width) */}
                  <View
                    style={[
                      styles.cardCol3,
                      !isGave ? styles.colGotHighlighted : styles.colBlank,
                      !isGave && styles.cardCol3WithRightWave,
                    ]}
                  >
                    {!isGave ? (
                      <Text style={[styles.amountGotText, isCalculated && styles.amountCalculatedText]}>
                        ₹ {item.amount.toLocaleString('en-IN')}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              </CalculatedRowAnimatedBorder>
          </View>
          );
        }}
      />

      {/* 4. PINNED BOTTOM ACTION BAR */}
      <View style={[styles.bottomBarContainer, { paddingBottom: bottomInset + 6 }]}>
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.btnGave]}
            onPress={() =>
              navigation.navigate('AddTransaction', { customerId: customer.id, initialType: 'gave' })
            }
            activeOpacity={0.85}
          >
            <ArrowGaveIcon size={18} color="#FFFFFF" style={styles.btnIcon} />
            <View style={styles.btnTextCol}>
              <Text style={styles.btnGaveText}>YOU GAVE ₹</Text>
              <Text style={styles.btnSubTextGave}>Aapne Diye</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.btnReceived]}
            onPress={() =>
              navigation.navigate('AddTransaction', { customerId: customer.id, initialType: 'got' })
            }
            activeOpacity={0.85}
          >
            <ArrowReceivedIcon size={18} color="#FFFFFF" style={styles.btnIcon} />
            <View style={styles.btnTextCol}>
              <Text style={styles.btnReceivedText}>YOU GOT ₹</Text>
              <Text style={styles.btnSubTextReceived}>Aapko Mile</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Instant UPI Receive QR Modal */}
      {profile?.upiId && (
        <UpiQrModal
          visible={showReceiveQrModal}
          onClose={() => setShowReceiveQrModal(false)}
          upiId={profile.upiId}
          name={profile.displayName}
          amount={formatted.amountRupees > 0 ? formatted.amountRupees : undefined}
        />
      )}

      {/* Edit History Modal: Displays previous 2 edits only */}
      <Modal
        visible={showEditsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Transaction Edit History</Text>
                <Text style={styles.modalSubtitle}>
                  Current: {selectedTxForEdits ? formatCurrency(selectedTxForEdits.amount) : ''} • Previous 2 edits
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseIconBtn}
                onPress={() => setShowEditsModal(false)}
              >
                <Text style={styles.modalCloseIconText}>✕</Text>
              </TouchableOpacity>
            </View>

            {loadingEdits ? (
              <ActivityIndicator size="small" color="#4F46E5" style={{ marginVertical: 20 }} />
            ) : selectedTxForEdits ? (
              <ScrollView style={styles.editsList} showsVerticalScrollIndicator={false}>
                <EditHistoryTable edits={selectedTxEdits} currentTx={selectedTxForEdits} />
              </ScrollView>
            ) : (
              <View style={styles.emptyEditsBox}>
                <Text style={styles.emptyEditsText}>
                  This transaction was edited, but no previous edit snapshot is available.
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowEditsModal(false)}
            >
              <Text style={styles.modalCloseBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Edit Customer Details Modal */}
      <Modal
        visible={showEditCustomerModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditCustomerModal(false)}
      >
        <View style={styles.editModalOverlay}>
          <View style={styles.editModalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Edit Customer Details</Text>
                <Text style={styles.modalSubtitle}>Update name, phone number, and shop/business</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowEditCustomerModal(false)}
                style={styles.modalCloseIconBtn}
              >
                <Text style={styles.modalCloseIconText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalFormScroll} keyboardShouldPersistTaps="handled">
              {/* Customer Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>CUSTOMER NAME *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="e.g. Ramesh Kumar"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Phone Number */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>PHONE NUMBER (OPTIONAL)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                />
              </View>

              {/* Shop / Business Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>SHOP / BUSINESS NAME (OPTIONAL)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editShop}
                  onChangeText={setEditShop}
                  placeholder="e.g. Kumar General Store"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Notes */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>NOTES (OPTIONAL)</Text>
                <TextInput
                  style={[styles.modalInput, styles.modalNotesInput]}
                  value={editNotes}
                  onChangeText={setEditNotes}
                  placeholder="e.g. Regular wholesale customer, daily milk supply"
                  placeholderTextColor="#94A3B8"
                  multiline
                />
              </View>
            </ScrollView>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowEditCustomerModal(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSaveBtn, isSavingCustomer && styles.modalSaveBtnDisabled]}
                onPress={handleSaveCustomer}
                disabled={isSavingCustomer}
                activeOpacity={0.85}
              >
                {isSavingCustomer ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSaveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Transaction Filter Modal */}
      <TransactionFilterModal
        visible={showFilterModal}
        currentFilter={filterState}
        transactions={sortedTransactions}
        onApply={(newFilter) => setFilterState(newFilter)}
        onClose={() => setShowFilterModal(false)}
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
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  // 1. Customer Identity Header
  identityHeader: {
    marginBottom: 16,
    paddingTop: 4,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4F46E5',
  },
  identityInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  editCustomerChip: {
    marginLeft: 4,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editCustomerChipText: {
    fontSize: 16,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  metaBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  metaBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },

  // 2. Hero Balance Section
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 20,
    position: 'relative',
    borderWidth: 1.5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  heroCardReceive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  heroCardPay: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECDD3',
  },
  heroCardSettled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  heroContent: {
    padding: 20,
    zIndex: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  heroBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  heroBadgeReceive: {
    backgroundColor: '#D1FAE5',
  },
  heroBadgePay: {
    backgroundColor: '#FEE2E2',
  },
  heroBadgeSettled: {
    backgroundColor: '#E2E8F0',
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroBadgeTextReceive: {
    color: '#047857',
  },
  heroBadgeTextPay: {
    color: '#B91C1C',
  },
  heroBadgeTextSettled: {
    color: '#475569',
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginVertical: 4,
  },
  textReceiveDark: {
    color: '#065F46',
  },
  textPayDark: {
    color: '#9F1239',
  },
  textSettledDark: {
    color: '#1E293B',
  },
  heroFootnote: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
    paddingTop: 10,
  },
  quickNavBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  quickNavBtnActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#6366F1',
  },
  quickNavText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  quickNavTextActive: {
    color: '#4F46E5',
    fontWeight: '800',
  },

  // Active Filter Banner
  activeFilterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  activeFilterLeft: {
    flex: 1,
    marginRight: 8,
  },
  activeFilterTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3730A3',
  },
  activeFilterSub: {
    fontSize: 10.5,
    color: '#6366F1',
    marginTop: 1,
  },
  clearFilterBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  clearFilterBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },

  // Calculated Transaction Checkpoint Styles
  calculatedCardWrapper: {
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#F59E0B',
    marginBottom: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFBEB',
  },
  calculatedMilestoneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  calculatedMilestoneBannerText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.3,
  },
  undoCalculatedTag: {
    backgroundColor: '#FDE68A',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoCalculatedTagText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#78350F',
  },
  threeColRowCardCalculated: {
    backgroundColor: '#FFFDF0',
    borderColor: 'transparent',
    marginBottom: 0,
    borderWidth: 0,
  },
  runningBalBadgeCalculated: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  runningBalTextCalculated: {
    color: '#92400E',
    fontWeight: '800',
  },
  tagCalculatedBtn: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  tagCalculatedBtnText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
  },
  entryNoteTextCalculated: {
    fontStyle: 'italic',
    fontWeight: '700',
    color: '#78350F',
  },
  entryDateTimeTextCalculated: {
    color: '#92400E',
    fontWeight: '800',
  },
  amountCalculatedText: {
    fontWeight: '900',
  },

  // 3. Section Header
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 12,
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

  // 3. 3-Column Table Header Architecture
  tableHeaderSection: {
    marginTop: 6,
    marginBottom: 4,
  },
  dateGroupBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  dateDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dateGroupBadge: {
    marginHorizontal: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  dateGroupBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#3B82F6',
  },
  threeColHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
  },
  headerCol1: {
    flex: 1.8,
  },
  headerCol1Text: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  headerCol2: {
    flex: 1,
    alignItems: 'center',
  },
  headerCol2Text: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.4,
  },
  headerCol3: {
    flex: 1,
    alignItems: 'flex-end',
    paddingRight: 6,
  },
  headerCol3Text: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.4,
  },
  headerSubtext: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },

  // 4. 3-Column Transaction Row Card with Scalloped Wavy Ticket Edge
  threeColRowCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
    minHeight: 88,
  },
  cardCol1: {
    flex: 1.8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  cardCol1WithLeftWave: {
    paddingLeft: 18,
  },
  entryDateTimeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 4,
  },
  runningBalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 5,
  },
  runningBalBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  runningBalPositive: {
    backgroundColor: '#ECFDF5',
  },
  runningBalNegative: {
    backgroundColor: '#FEF2F2',
  },
  runningBalText: {
    fontSize: 11,
    fontWeight: '700',
  },
  runningBalTextPositive: {
    color: '#059669',
  },
  runningBalTextNegative: {
    color: '#DC2626',
  },
  entryNoteText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#475569',
    lineHeight: 16,
  },
  entryShopText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },

  // Column 2: You Gave
  cardCol2: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderLeftWidth: 1,
    borderLeftColor: '#F1F5F9',
  },
  colGaveHighlighted: {
    backgroundColor: '#FEF2F2',
  },
  amountGaveText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#DC2626',
    letterSpacing: -0.2,
  },

  // Column 3: You Got
  cardCol3: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderLeftWidth: 1,
    borderLeftColor: '#F1F5F9',
  },
  colGotHighlighted: {
    backgroundColor: '#ECFDF5',
  },
  cardCol3WithRightWave: {
    paddingRight: 16,
  },
  amountGotText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
    letterSpacing: -0.2,
  },
  colBlank: {
    backgroundColor: '#FFFFFF',
  },

  // Empty State
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 10,
  },
  emptyIcon: {
    fontSize: 38,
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

  // Bottom Floating Action Bar
  bottomBarContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 6,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  btnIcon: {
    marginRight: 6,
  },
  btnGave: {
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
  },
  btnReceived: {
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
  },
  btnTextCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGaveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  btnSubTextGave: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: -1,
  },
  btnReceivedText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  btnSubTextReceived: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: -1,
  },

  // Edited badges & pills
  editedTag: {
    marginLeft: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  editedTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  editedInlineHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },

  // Edit History Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseIconBtn: {
    padding: 4,
  },
  modalCloseIconText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#64748B',
  },
  emptyEditsBox: {
    padding: 20,
    alignItems: 'center',
  },
  emptyEditsText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  editsList: {
    marginBottom: 16,
  },
  editCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  editCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 6,
  },
  editCardBadge: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.5,
  },
  editCardDate: {
    fontSize: 11,
    color: '#64748B',
  },
  editRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  editFieldLabel: {
    width: 95,
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  editFieldValue: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  modalCloseBtn: {
    backgroundColor: '#4F46E5',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Edit Customer Modal Styles
  editModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  editModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '90%',
  },
  modalFormScroll: {
    marginBottom: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  modalInput: {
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
  modalNotesInput: {
    minHeight: 70,
    height: 'auto',
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    marginBottom: Platform.OS === 'ios' ? 20 : 8,
  },
  modalCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalSaveBtn: {
    flex: 1.6,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  modalSaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
