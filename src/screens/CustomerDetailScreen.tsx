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
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCustomerLedger } from '../hooks/useCustomerLedger';
import { formatCurrency, formatPersonalBalance } from '../utils/money';
import { formatReceiptFileName } from '../utils/imagePicker';
import { OfflineBanner } from '../components/OfflineBanner';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';
import { PrivacyAmount } from '../components/PrivacyAmount';
import { EmptyStateView } from '../components/EmptyStateView';
import { BankCapitalAnimation } from '../components/BankCapitalAnimation';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { ArrowGaveIcon, ArrowReceivedIcon, ShareNetworkIcon, EditPencilIcon, WhatsAppBubbleIcon, TrashActionIcon } from '../components/svg/LedgerIcons';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { BidirectionalSwipeRow } from '../components/BidirectionalSwipeRow';
import { showUndoSnackbar } from '../components/UndoSnackbar';
import { useApp } from '../context/AppContext';
import { UpiQrModal } from '../components/UpiQrModal';
import { buildUpiUri } from '../utils/upi';
import { formatPolitePaymentReminder, ReminderTone } from '../utils/whatsappSummary';
import { shareToWhatsAppOrSystem } from '../utils/clipboard';
import { WavyTicketEdge } from '../components/svg/WavyTicketEdge';
import { EditHistoryTable } from '../components/EditHistoryTable';
import {
  LedgerQuickFilterBar,
  QuickDateFilter,
  QuickPaymentFilter,
  filterLedgerItemsByQuickFilters,
} from '../components/LedgerQuickFilterBar';
import { PersonalTransaction, TransactionEdit, Attachment } from '../types/index';
import { AttachmentPreviewModal, PreviewableAttachment } from '../components/AttachmentPreviewModal';
import { TransactionFilterModal, FilterState } from '../components/TransactionFilterModal';
import { ShareStatementModal } from '../components/ShareStatementModal';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { theme } from '../utils/theme';
import { AvatarBadge } from '../components/AvatarBadge';
import { pickAvatarImage } from '../utils/imagePicker';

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
  const { profile, app, colors, isDarkMode, themeMode, privacyMode, currency, language, t } = useApp();
  const isHinglish = language === 'hinglish' || language === 'en_hinglish';
  const isPureHinglish = language === 'hinglish';
  const [showReceiveQrModal, setShowReceiveQrModal] = useState(false);
  const [selectedTxEdits, setSelectedTxEdits] = useState<TransactionEdit[]>([]);
  const [selectedTxForEdits, setSelectedTxForEdits] = useState<PersonalTransaction | null>(null);
  const [showEditsModal, setShowEditsModal] = useState(false);
  const [loadingEdits, setLoadingEdits] = useState(false);

  // Filter & Share state
  const [filterState, setFilterState] = useState<FilterState>({ mode: 'all' });
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showBillsGallery, setShowBillsGallery] = useState(false);
  const [billsViewMode, setBillsViewMode] = useState<'grid' | 'list'>('grid');
  const tableHeaderYRef = React.useRef(0);
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const [loadingBills, setLoadingBills] = useState(false);
  const [billItems, setBillItems] = useState<Array<{ attachment: Attachment; tx: PersonalTransaction }>>([]);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);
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
  const [quickDateFilter, setQuickDateFilter] = useState<QuickDateFilter>('all');
  const [quickPaymentFilter, setQuickPaymentFilter] = useState<QuickPaymentFilter>('all');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editShop, setEditShop] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | undefined>(undefined);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);

  const { customer, transactions, isLoading, isRefreshing, reload } = useCustomerLedger(customerId);

  const handleOpenEditCustomer = () => {
    if (!customer) return;
    setEditName(customer.name || '');
    setEditPhone(customer.phoneNumber || '');
    setEditShop(customer.defaultShopName || '');
    setEditNotes(customer.notes || '');
    setEditAvatarUrl(customer.avatarUrl);
    setShowEditCustomerModal(true);
  };

  const handlePickCustomerPhoto = async () => {
    const uri = await pickAvatarImage();
    if (uri) {
      setEditAvatarUrl(uri);
    }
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
        avatarUrl: editAvatarUrl || '',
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
    let base = sortedTransactions;

    if (filterState.mode === 'prev_calculated') {
      const latestCalcIndex = sortedTransactions.findIndex((t) => t.isCalculated);
      base = latestCalcIndex === -1 ? sortedTransactions : sortedTransactions.slice(0, latestCalcIndex);
    } else if (filterState.mode === 'month' && filterState.selectedMonth) {
      base = sortedTransactions.filter((t) =>
        t.transactionDate.startsWith(filterState.selectedMonth!)
      );
    } else if (filterState.mode === 'date_range' && filterState.startDate && filterState.endDate) {
      base = sortedTransactions.filter((t) => {
        const d = (t.transactionDate || '').split('T')[0] || '';
        return Boolean(d && d >= filterState.startDate! && d <= filterState.endDate!);
      });
    }

    const sortBy = filterState.sortBy || 'newest';
    const sortedByChoice = sortBy === 'newest' ? base : [...base].sort((a, b) => {
      if (sortBy === 'oldest') {
        const dateDiff = new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime();
        if (dateDiff !== 0) return dateDiff;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      if (sortBy === 'highest') {
        return b.amount - a.amount;
      }
      return a.amount - b.amount;
    });

    return filterLedgerItemsByQuickFilters(
      sortedByChoice,
      (t) => t.transactionDate,
      (t) => t.note,
      quickDateFilter,
      quickPaymentFilter
    );
  }, [sortedTransactions, filterState, quickDateFilter, quickPaymentFilter]);

  const isFilterOrSortActive =
    filterState.mode !== 'all' || Boolean(filterState.sortBy && filterState.sortBy !== 'newest');

  const handleOpenBillsGallery = async () => {
    setShowBillsGallery(true);
    if (!app || transactions.length === 0) {
      setBillItems([]);
      return;
    }
    setLoadingBills(true);
    try {
      const grouped = await Promise.all(
        transactions.map(async (tx) => {
          const atts = await app.attachmentRepo.getAttachmentsForEntity(tx.id);
          return atts.map((attachment) => ({ attachment, tx }));
        })
      );
      setBillItems(grouped.flat());
    } catch (err) {
      console.warn('Failed to load customer bills:', err);
      setBillItems([]);
    } finally {
      setLoadingBills(false);
    }
  };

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

  const handleSwipeDeleteTransaction = (tx: PersonalTransaction) => {
    if (!app) return;
    const execute = async () => {
      try {
        await app.transactionRepo.softDeleteTransaction(tx.id, profile?.id);
        await reload();
        showUndoSnackbar({
          message: 'Transaction moved to Bin',
          onUndo: async () => {
            await app.transactionRepo.restoreTransaction(tx.id);
            await reload();
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to move transaction to Bin';
        if (Platform.OS === 'web') {
          window.alert(msg);
        } else {
          Alert.alert('Delete Failed', msg);
        }
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Move this transaction to Bin?')) {
        void execute();
      }
      return;
    }

    Alert.alert('Move to Bin?', 'You can restore this transaction later from the Bin.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move to Bin', style: 'destructive', onPress: () => void execute() },
    ]);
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

  if (isLoading && !isRefreshing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  if (!customer) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas }]}>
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

  const renderThreeColHeaderBar = () => (
    <View
      style={[
        styles.threeColHeader,
        {
          backgroundColor: colors.surface1,
          borderColor: colors.borderSubtle,
        },
      ]}
    >
      <View style={styles.headerCol1}>
        <Text style={[styles.headerCol1Text, { color: colors.inkSecondary }]}>
          {isPureHinglish ? 'HISAAB' : 'ENTRIES'}
        </Text>
      </View>
      <View style={styles.headerCol2}>
        <Text style={styles.headerCol2Text}>{isPureHinglish ? 'AAPNE DIYE' : 'YOU GAVE'}</Text>
        {language === 'en_hinglish' ? (
          <Text style={[styles.headerSubtext, { color: colors.liabilityPrimary }]}>Aapne Diye</Text>
        ) : null}
      </View>
      <View style={styles.headerCol3}>
        <Text style={styles.headerCol3Text}>{isPureHinglish ? 'AAPKO MILE' : 'YOU GOT'}</Text>
        {language === 'en_hinglish' ? (
          <Text style={[styles.headerSubtext, { color: colors.assetPrimary }]}>Aapko Mile</Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <View style={{ flex: 1, position: 'relative' }}>
        {showStickyHeader && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 20,
              paddingHorizontal: 16,
              paddingTop: 6,
              paddingBottom: 4,
              backgroundColor: colors.canvas,
            }}
          >
            {renderThreeColHeaderBar()}
          </View>
        )}

      <FlatList
        style={styles.flatList}
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
        contentContainerStyle={[styles.listContent, { paddingBottom: 85 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const threshold = Math.max(0, tableHeaderYRef.current - 6);
          const shouldShow = tableHeaderYRef.current > 0 && y >= threshold;
          if (shouldShow !== showStickyHeader) {
            setShowStickyHeader(shouldShow);
          }
        }}
        ListHeaderComponent={
          <>
            {/* 1. CUSTOMER IDENTITY HEADER (Tap to Edit, Share on Right) */}
            <View
              style={[
                styles.identityHeader,
                {
                  backgroundColor: colors.surface1,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <View style={styles.identityTopBarRow}>
                <TouchableOpacity
                  style={[styles.identityRow, { flex: 1, marginRight: 10 }]}
                  onPress={handleOpenEditCustomer}
                  activeOpacity={0.7}
                >
                  <AvatarBadge
                    name={customer.name}
                    imageUrl={customer.avatarUrl}
                    size={48}
                    borderRadius={24}
                    isDarkMode={isDarkMode}
                    style={{ marginRight: 12 }}
                  />
                  <View style={styles.identityInfo}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text
                        style={[
                          styles.customerName,
                          {
                            color: colors.inkPrimary,
                            fontFamily: theme.typography.fonts.headingBold,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {customer.name}
                      </Text>
                      <View
                        style={[
                          styles.editCustomerChip,
                          { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                        ]}
                      >
                        <EditPencilIcon size={13} color={colors.brandPrimary} />
                      </View>
                    </View>
                    <View style={styles.metaRow}>
                      {customer.defaultShopName ? (
                        <View style={[styles.metaBadge, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                          <Text style={[styles.metaBadgeText, { color: colors.inkSecondary }]}>
                            🏪 {customer.defaultShopName}
                          </Text>
                        </View>
                      ) : null}
                      {customer.phoneNumber ? (
                        <View style={[styles.metaBadge, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                          <Text style={[styles.metaBadgeText, { color: colors.inkSecondary }]}>
                            📞 {customer.phoneNumber}
                          </Text>
                        </View>
                      ) : null}
                      {customer.notes ? (
                        <View style={[styles.metaBadge, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
                          <Text style={[styles.metaBadgeText, { color: colors.inkSecondary }]}>
                            📝 {customer.notes}
                          </Text>
                        </View>
                      ) : null}
                      {!customer.defaultShopName && !customer.phoneNumber && !customer.notes && (
                        <View
                          style={[
                            styles.metaBadgeEmpty,
                            { backgroundColor: colors.canvas, borderColor: colors.borderSubtle },
                          ]}
                        >
                          <Text style={[styles.metaBadgeText, { color: colors.inkSecondary }]}>
                            + Tap to add contact or shop
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.headerShareBtn,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  ]}
                  onPress={() => setShowShareModal(true)}
                  activeOpacity={0.65}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <ShareNetworkIcon size={19} color={colors.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. HERO BALANCE SECTION (Dominant Anchor with Corner SVG Geometry) */}
            <View
              style={[
                styles.heroCard,
                isDarkMode
                  ? {
                      backgroundColor: isReceive ? '#0F241D' : isPay ? '#261419' : colors.surface1,
                      borderColor: isReceive ? '#1E4638' : isPay ? '#4A2029' : colors.borderSubtle,
                    }
                  : isReceive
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
                      isDarkMode
                        ? { color: isReceive ? colors.assetPrimary : isPay ? colors.liabilityPrimary : colors.inkSecondary }
                        : isReceive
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
                      isDarkMode
                        ? { backgroundColor: isReceive ? colors.assetBg : isPay ? colors.liabilityBg : colors.surface2 }
                        : isReceive
                        ? styles.heroBadgeReceive
                        : isPay
                        ? styles.heroBadgePay
                        : styles.heroBadgeSettled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.heroBadgeText,
                        isDarkMode
                          ? { color: isReceive ? colors.assetPrimary : isPay ? colors.liabilityPrimary : colors.inkSecondary }
                          : isReceive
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

                <PrivacyAmount
                  privacyMode={privacyMode}
                  showHint
                  hintColor={colors.inkTertiary}
                  style={[
                    styles.heroAmount,
                    { fontFamily: theme.typography.fonts.headingBold },
                    isDarkMode
                      ? { color: isReceive ? colors.assetPrimary : isPay ? colors.liabilityPrimary : colors.inkPrimary }
                      : isReceive
                      ? styles.textReceiveDark
                      : isPay
                      ? styles.textPayDark
                      : { color: colors.inkPrimary },
                  ]}
                >
                  <Text
                    style={[
                      styles.heroAmount,
                      { fontFamily: theme.typography.fonts.headingBold },
                      isDarkMode
                        ? { color: isReceive ? colors.assetPrimary : isPay ? colors.liabilityPrimary : colors.inkPrimary }
                        : isReceive
                        ? styles.textReceiveDark
                        : isPay
                        ? styles.textPayDark
                        : { color: colors.inkPrimary },
                    ]}
                  >
                    {formatCurrency(formatted.amountRupees)}
                  </Text>
                </PrivacyAmount>
                <HandDrawnUnderline
                  width={125}
                  height={7}
                  color={
                    isReceive
                      ? colors.assetPrimary
                      : isPay
                      ? colors.liabilityPrimary
                      : colors.brandPrimary
                  }
                  opacity={0.7}
                  style={{ marginTop: 2, marginBottom: 6 }}
                />

                <Text style={[styles.heroFootnote, { color: colors.inkSecondary }]}>
                  {isReceive
                    ? 'Customer owes you this balance'
                    : isPay
                    ? 'You owe this balance to customer'
                    : 'All dues and payments are fully settled'}
                </Text>

                {/* Quick Action Navigation Links: Scrollable horizontally on mobile */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  nestedScrollEnabled={true}
                  style={styles.quickNavScroll}
                  contentContainerStyle={styles.quickNavRow}
                >
                  {isReceive && profile?.upiId ? (
                    <TouchableOpacity
                      style={[
                        styles.quickNavBtn,
                        {
                          backgroundColor: isDarkMode ? colors.assetBg : '#ECFDF5',
                          borderColor: isDarkMode ? colors.assetPrimary : '#A7F3D0',
                        },
                      ]}
                      onPress={() => setShowReceiveQrModal(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.quickNavText, { color: isDarkMode ? colors.assetPrimary : '#047857' }]}>
                        📱 Receive QR
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  {isReceive ? (
                    <TouchableOpacity
                      style={[
                        styles.quickNavBtn,
                        {
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          backgroundColor: colors.brandTint,
                          borderColor: colors.brandPrimary,
                        },
                      ]}
                      onPress={async () => {
                        let tone: ReminderTone = 'polite';
                        let includeUpi = true;
                        if (app) {
                          const [tonePref, upiPref] = await Promise.all([
                            app.secureStorage.get('kc_pref_reminder_tone'),
                            app.secureStorage.get('kc_pref_include_upi_in_reminders'),
                          ]);
                          if (tonePref === 'polite' || tonePref === 'short' || tonePref === 'formal') {
                            tone = tonePref;
                          }
                          if (upiPref !== null) {
                            includeUpi = upiPref === 'true';
                          }
                        }
                        const upiRes =
                          includeUpi && profile?.upiId
                            ? buildUpiUri({
                                upiId: profile.upiId,
                                payeeName: profile.displayName || 'KhataCircle User',
                                amount: formatted.amountRupees,
                                note: `KhataCircle ledger settlement`,
                              })
                            : { uri: null };
                        const msg = formatPolitePaymentReminder({
                          recipientName: customer.name,
                          amountRupees: formatted.amountRupees,
                          senderName: profile?.displayName,
                          shopName: customer.defaultShopName,
                          upiId: includeUpi ? profile?.upiId : undefined,
                          upiLink: includeUpi ? upiRes.uri || undefined : undefined,
                          tone,
                          includeUpi,
                        });
                        void shareToWhatsAppOrSystem(msg, `Payment Reminder for ${customer.name}`, customer.phoneNumber);
                      }}
                      activeOpacity={0.7}
                    >
                      <WhatsAppBubbleIcon size={14} color={colors.brandPrimary} />
                      <Text style={[styles.quickNavText, { color: colors.brandPrimary }]}>Remind</Text>
                    </TouchableOpacity>
                  ) : null}

                  {(isReceive || isPay) && formatted.amountRupees > 0 ? (
                    <TouchableOpacity
                      style={[
                        styles.quickNavBtn,
                        {
                          backgroundColor: isReceive ? colors.assetBg : colors.liabilityBg,
                          borderColor: isReceive ? colors.assetPrimary : colors.liabilityPrimary,
                        },
                      ]}
                      onPress={() =>
                        navigation.navigate('AddTransaction', {
                          customerId,
                          initialType: isReceive ? 'got' : 'gave',
                          initialAmount: formatted.amountRupees,
                          initialNote: 'Full Settlement',
                        })
                      }
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.quickNavText,
                          {
                            color: isReceive ? colors.assetPrimary : colors.liabilityPrimary,
                            fontWeight: '800',
                          },
                        ]}
                      >
                        ✅ Settle {privacyMode ? '₹••••' : formatCurrency(formatted.amountRupees)}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.quickNavBtn,
                      isDarkMode && { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#E0F2FE', borderColor: '#7DD3FC' },
                    ]}
                    onPress={() => void handleOpenBillsGallery()}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.quickNavText, isDarkMode && { color: colors.inkPrimary }]}>
                      🖼️ {t('customer.bills')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickNavBtn,
                      isDarkMode && { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' },
                    ]}
                    onPress={() => navigation.navigate('CustomerAnalytics', { customerId })}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.quickNavText, isDarkMode && { color: colors.inkPrimary }]}>
                      📊 {t('customer.analytics')} & PDF
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickNavBtn,
                      isDarkMode && { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#FFE4E6', borderColor: '#FDA4AF' },
                    ]}
                    onPress={() => navigation.navigate('CustomerRecycleBin', { customerId })}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.quickNavText, isDarkMode && { color: colors.inkPrimary }]}>
                      🗑️ {t('customer.bin')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickNavBtn,
                      isDarkMode && { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      themeMode === 'pastel' && { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
                      isFilterOrSortActive && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
                    ]}
                    onPress={() => setShowFilterModal(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.quickNavText,
                        isDarkMode && { color: colors.inkPrimary },
                        isFilterOrSortActive && { color: colors.brandPrimary, fontWeight: '800' },
                      ]}
                    >
                      🔍 {t('customer.filter')}{isFilterOrSortActive ? ' • Active' : ''}
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </View>

            <LedgerQuickFilterBar
              dateFilter={quickDateFilter}
              paymentFilter={quickPaymentFilter}
              onChangeDateFilter={setQuickDateFilter}
              onChangePaymentFilter={setQuickPaymentFilter}
              contentPaddingHorizontal={0}
            />

            {/* 3. 3-COLUMN TABLE HEADER ARCHITECTURE */}
            <View
              style={styles.tableHeaderSection}
              onLayout={(e) => {
                tableHeaderYRef.current = e.nativeEvent.layout.y;
              }}
            >
              {renderThreeColHeaderBar()}

              {/* Active Filter Indicator Banner */}
              {isFilterOrSortActive && (
                <View style={styles.activeFilterBanner}>
                  <View style={styles.activeFilterLeft}>
                    <Text style={styles.activeFilterTitle}>
                      🔍{' '}
                      {filterState.mode === 'prev_calculated'
                        ? 'Filtered: Entries After Prev Calculated'
                        : filterState.mode === 'month'
                        ? `Filtered: Month ${filterState.selectedMonth}`
                        : filterState.mode === 'date_range'
                        ? `Filtered: ${filterState.startDate} to ${filterState.endDate}`
                        : 'All Entries'}
                      {filterState.sortBy && filterState.sortBy !== 'newest'
                        ? ` • Sort: ${
                            filterState.sortBy === 'oldest'
                              ? 'Oldest'
                              : filterState.sortBy === 'highest'
                              ? 'Highest ₹'
                              : 'Lowest ₹'
                          }`
                        : ''}
                    </Text>
                    <Text style={styles.activeFilterSub}>
                      Showing {filteredTransactions.length} of {sortedTransactions.length} entries
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.clearFilterBtn}
                    onPress={() => setFilterState({ mode: 'all', sortBy: 'newest' })}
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
          <View
            style={[
              styles.emptyContainer,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            ]}
          >
            <BankCapitalAnimation size={128} style={styles.emptyAnimation} />
            <Text style={[styles.emptyTitle, { color: colors.inkPrimary }]}>
              {filterState.mode !== 'all'
                ? isPureHinglish
                  ? 'Koi Matching Entry Nahi Mili'
                  : 'No Matching Entries Found'
                : isPureHinglish
                ? 'Abhi Koi Entry Nahi Hai'
                : 'No Entries Recorded Yet'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.inkSecondary }]}>
              {filterState.mode !== 'all' ? (
                'Try clearing or adjusting your active filter to view more transactions.'
              ) : (
                <>
                  Tap{' '}
                  <Text style={{ color: colors.liabilityPrimary, fontWeight: '700' }}>
                    {isHinglish ? `"AAPNE DIYE ${currency.symbol.trim()}"` : `"YOU GAVE ${currency.symbol.trim()}"`}
                  </Text>{' '}
                  or{' '}
                  <Text style={{ color: colors.assetPrimary, fontWeight: '700' }}>
                    {isHinglish ? `"AAPKO MILE ${currency.symbol.trim()}"` : `"YOU GOT ${currency.symbol.trim()}"`}
                  </Text>{' '}
                  below to record the first transaction.
                </>
              )}
            </Text>
            {filterState.mode !== 'all' && (
              <TouchableOpacity
                style={[styles.clearFilterBtn, { marginTop: 12, backgroundColor: colors.brandTint }]}
                onPress={() => setFilterState({ mode: 'all' })}
              >
                <Text style={[styles.clearFilterBtnText, { color: colors.brandPrimary }]}>
                  Reset Filter to All
                </Text>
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
                  <View style={[styles.dateDividerLine, { backgroundColor: colors.borderSubtle }]} />
                  <View
                    style={[
                      styles.dateGroupBadge,
                      { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <Text style={[styles.dateGroupBadgeText, { color: colors.inkSecondary }]}>
                      {formatDateGroupHeader(item.transactionDate)}
                    </Text>
                  </View>
                  <View style={[styles.dateDividerLine, { backgroundColor: colors.borderSubtle }]} />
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
                    onPress: () => navigation.navigate('TransactionDetail', { transactionId: item.id }),
                  },
                  {
                    key: 'calc',
                    label: isCalculated ? 'Uncalc' : 'Calc',
                    icon: <Text style={{ fontSize: 16, fontWeight: '700', color: '#D97706' }}>{isCalculated ? '↺' : '⚡'}</Text>,
                    color: '#B45309',
                    bgColor: isDarkMode ? '#3B2E12' : '#FEF3C7',
                    onPress: () => void handleToggleCalculated(item),
                  },
                ]}
                rightActions={[
                  {
                    key: 'delete',
                    label: 'Bin',
                    icon: <TrashActionIcon size={18} color={colors.liabilityPrimary} />,
                    color: colors.liabilityPrimary,
                    bgColor: colors.liabilityBg,
                    onPress: () => handleSwipeDeleteTransaction(item),
                  },
                ]}
              >
              <CalculatedRowAnimatedBorder isCalculated={isCalculated}>
                {isCalculated && (
                  <View
                    style={[
                      styles.calculatedMilestoneBanner,
                      isDarkMode && { backgroundColor: '#3B2E12', borderBottomColor: '#785A1A' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calculatedMilestoneBannerText,
                        isDarkMode && { color: '#FDE68A' },
                      ]}
                    >
                      ⚡ CALCULATED TILL THIS TRANSACTION
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.undoCalculatedTag,
                        isDarkMode && { backgroundColor: '#785A1A' },
                      ]}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleToggleCalculated(item);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      disabled={isTogglingCalculatedId === item.id}
                    >
                      <Text
                        style={[
                          styles.undoCalculatedTagText,
                          isDarkMode && { color: '#FEF3C7' },
                        ]}
                      >
                        {isTogglingCalculatedId === item.id ? '...' : '↺'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.threeColRowCard,
                    {
                      backgroundColor: colors.surface1,
                      borderColor: colors.borderSubtle,
                    },
                    isCalculated && {
                      backgroundColor: isDarkMode ? '#251F12' : '#FFFDF0',
                      borderColor: 'transparent',
                      marginBottom: 0,
                      borderWidth: 0,
                    },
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
                    {(() => {
                      const d = new Date(item.transactionDate);
                      const datePart = d.toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: '2-digit',
                      });
                      const timePart = d.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <Text
                          style={[
                            styles.entryDateTimeText,
                            { color: colors.inkSecondary },
                            isCalculated && !isDarkMode && styles.entryDateTimeTextCalculated,
                          ]}
                        >
                          {`${datePart} • ${timePart}`}
                        </Text>
                      );
                    })()}

                    <View style={styles.runningBalRow}>
                      <View
                        style={[
                          styles.runningBalBadge,
                          isDarkMode
                            ? {
                                backgroundColor: isCalculated
                                  ? '#3B2E12'
                                  : isBalPositive
                                  ? colors.assetBg
                                  : colors.liabilityBg,
                              }
                            : isBalPositive
                            ? styles.runningBalPositive
                            : styles.runningBalNegative,
                          !isDarkMode && isCalculated && styles.runningBalBadgeCalculated,
                        ]}
                      >
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          maskText="Bal. ₹••••"
                          style={[
                            styles.runningBalText,
                            isDarkMode
                              ? {
                                  color: isCalculated
                                    ? '#FDE68A'
                                    : isBalPositive
                                    ? colors.assetPrimary
                                    : colors.liabilityPrimary,
                                }
                              : isBalPositive
                              ? styles.runningBalTextPositive
                              : styles.runningBalTextNegative,
                            !isDarkMode && isCalculated && styles.runningBalTextCalculated,
                          ]}
                        >
                          <Text
                            style={[
                              styles.runningBalText,
                              isDarkMode
                                ? {
                                    color: isCalculated
                                      ? '#FDE68A'
                                      : isBalPositive
                                      ? colors.assetPrimary
                                      : colors.liabilityPrimary,
                                  }
                                : isBalPositive
                                ? styles.runningBalTextPositive
                                : styles.runningBalTextNegative,
                              !isDarkMode && isCalculated && styles.runningBalTextCalculated,
                            ]}
                          >
                            Bal. ₹ {Math.abs(runningBal).toLocaleString('en-IN')}
                          </Text>
                        </PrivacyAmount>
                      </View>

                      {(() => {
                        const parsedApp = extractTransactionMetaFromNote(item.note).paymentApp;
                        return parsedApp ? (
                          <View style={{ marginLeft: 4 }}>
                            <PaymentAppIcon id={parsedApp} size={17} />
                          </View>
                        ) : null;
                      })()}
                    </View>

                    <Text
                      style={[
                        styles.entryNoteText,
                        { color: colors.inkPrimary, fontFamily: theme.typography.fonts.bodySemiBold },
                        !isDarkMode && isCalculated && styles.entryNoteTextCalculated,
                      ]}
                      numberOfLines={2}
                    >
                      {extractTransactionMetaFromNote(item.note).cleanText ||
                        (isGave ? 'Payment Given' : 'Payment Received')}
                    </Text>

                    {item.shopBusinessName ? (
                      <Text style={[styles.entryShopText, { color: colors.inkSecondary }]} numberOfLines={1}>
                        🏪 {item.shopBusinessName}
                      </Text>
                    ) : null}

                    {item.isEdited && (
                      <TouchableOpacity
                        style={[styles.editedTag, { marginLeft: 0, marginTop: 4, alignSelf: 'flex-start' }]}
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

                  {/* Column 2: You Gave (~26% width) */}
                  <View
                    style={[
                      styles.cardCol2,
                      {
                        backgroundColor: isGave
                          ? isDarkMode
                            ? 'rgba(239, 68, 68, 0.22)'
                            : '#FFE4E6'
                          : isCalculated
                          ? isDarkMode
                            ? '#251F12'
                            : '#FFFDF0'
                          : colors.surface1,
                        overflow: 'hidden',
                      },
                    ]}
                  >
                    {isGave ? (
                      <>
                        <Svg
                          width="100%"
                          height="100%"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="xMidYMid meet"
                          style={StyleSheet.absoluteFill}
                          pointerEvents="none"
                        >
                          <SvgPath
                            d="M 0 72 L 42 30 L 24 12 L 94 6 L 88 76 L 70 58 L 28 100 Z"
                            fill={isCalculated ? (isDarkMode ? '#251F12' : '#FFFDF0') : colors.surface1}
                          />
                        </Svg>
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          style={[
                            styles.amountGaveText,
                            isDarkMode && { color: colors.liabilityPrimary },
                            !isDarkMode && isCalculated && styles.amountCalculatedText,
                          ]}
                        >
                          <Text
                            style={[
                              styles.amountGaveText,
                              isDarkMode && { color: colors.liabilityPrimary },
                              !isDarkMode && isCalculated && styles.amountCalculatedText,
                            ]}
                          >
                            ₹ {item.amount.toLocaleString('en-IN')}
                          </Text>
                        </PrivacyAmount>
                      </>
                    ) : null}
                  </View>

                  {/* Column 3: You Got (~26% width) */}
                  <View
                    style={[
                      styles.cardCol3,
                      {
                        backgroundColor: !isGave
                          ? isDarkMode
                            ? 'rgba(16, 185, 129, 0.22)'
                            : '#DCFCE7'
                          : isCalculated
                          ? isDarkMode
                            ? '#251F12'
                            : '#FFFDF0'
                          : colors.surface1,
                        overflow: 'hidden',
                      },
                      !isGave && styles.cardCol3WithRightWave,
                    ]}
                  >
                    {!isGave ? (
                      <>
                        <Svg
                          width="100%"
                          height="100%"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="xMidYMid meet"
                          style={StyleSheet.absoluteFill}
                          pointerEvents="none"
                        >
                          <SvgPath
                            d="M 100 28 L 58 70 L 76 88 L 6 94 L 12 24 L 30 42 L 72 0 Z"
                            fill={isCalculated ? (isDarkMode ? '#251F12' : '#FFFDF0') : colors.surface1}
                          />
                        </Svg>
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          style={[
                            styles.amountGotText,
                          isDarkMode && { color: colors.assetPrimary },
                          !isDarkMode && isCalculated && styles.amountCalculatedText,
                        ]}
                      >
                        <Text
                          style={[
                            styles.amountGotText,
                            isDarkMode && { color: colors.assetPrimary },
                            !isDarkMode && isCalculated && styles.amountCalculatedText,
                          ]}
                        >
                          ₹ {item.amount.toLocaleString('en-IN')}
                        </Text>
                      </PrivacyAmount>
                      </>
                    ) : null}
                  </View>
                </TouchableOpacity>
              </CalculatedRowAnimatedBorder>
              </BidirectionalSwipeRow>
          </View>
          );
        }}
      />
      </View>

      {/* 4. PINNED BOTTOM ACTION BAR */}
      <View
        style={[
          styles.bottomBarContainer,
          {
            paddingBottom: bottomInset + 6,
            backgroundColor: colors.surface1,
            borderTopColor: colors.borderSubtle,
          },
        ]}
      >
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.btnGave,
              themeMode === 'dim' && {
                backgroundColor: colors.liabilityDark,
                borderColor: colors.liabilityPrimary,
                shadowOpacity: 0,
              },
            ]}
            onPress={() =>
              navigation.navigate('AddTransaction', { customerId: customer.id, initialType: 'gave' })
            }
            activeOpacity={0.85}
          >
            <ArrowGaveIcon
              size={18}
              color={themeMode === 'dim' ? colors.inkPrimary : '#FFFFFF'}
              style={styles.btnIcon}
            />
            <View style={styles.btnTextCol}>
              <Text style={[styles.btnGaveText, themeMode === 'dim' && { color: colors.inkPrimary }]}>
                {isPureHinglish ? `AAPNE DIYE ${currency.symbol.trim()}` : `YOU GAVE ${currency.symbol.trim()}`}
              </Text>
              {language === 'en_hinglish' ? (
                <Text style={[styles.btnSubTextGave, themeMode === 'dim' && { color: colors.inkPrimary, opacity: 0.85 }]}>
                  Aapne Diye
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.btnReceived,
              themeMode === 'dim' && {
                backgroundColor: colors.assetDark,
                borderColor: colors.assetPrimary,
                shadowOpacity: 0,
              },
            ]}
            onPress={() =>
              navigation.navigate('AddTransaction', { customerId: customer.id, initialType: 'got' })
            }
            activeOpacity={0.85}
          >
            <ArrowReceivedIcon
              size={18}
              color={themeMode === 'dim' ? colors.inkPrimary : '#FFFFFF'}
              style={styles.btnIcon}
            />
            <View style={styles.btnTextCol}>
              <Text style={[styles.btnReceivedText, themeMode === 'dim' && { color: colors.inkPrimary }]}>
                {isPureHinglish ? `AAPKO MILE ${currency.symbol.trim()}` : `YOU GOT ${currency.symbol.trim()}`}
              </Text>
              {language === 'en_hinglish' ? (
                <Text style={[styles.btnSubTextReceived, themeMode === 'dim' && { color: colors.inkPrimary, opacity: 0.85 }]}>
                  Aapko Mile
                </Text>
              ) : null}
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
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.modalContent, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Transaction Edit History</Text>
                <Text style={[styles.modalSubtitle, { color: colors.inkSecondary }]}>
                  Current: {selectedTxForEdits ? formatCurrency(selectedTxForEdits.amount) : ''} • Previous 2 edits
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseIconBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => setShowEditsModal(false)}
              >
                <Text style={[styles.modalCloseIconText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {loadingEdits ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} style={{ marginVertical: 20 }} />
            ) : selectedTxForEdits ? (
              <ScrollView style={styles.editsList} showsVerticalScrollIndicator={false}>
                <EditHistoryTable edits={selectedTxEdits} currentTx={selectedTxForEdits} />
              </ScrollView>
            ) : (
              <View style={[styles.emptyEditsBox, { backgroundColor: colors.surface2 }]}>
                <Text style={[styles.emptyEditsText, { color: colors.inkSecondary }]}>
                  This transaction was edited, but no previous edit snapshot is available.
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.modalCloseBtn, { backgroundColor: colors.brandPrimary }]}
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
        <View style={[styles.editModalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.editModalCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Edit Customer Details</Text>
                <Text style={[styles.modalSubtitle, { color: colors.inkSecondary }]}>
                  Update name, phone number, and shop/business
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowEditCustomerModal(false)}
                style={[styles.modalCloseIconBtn, { backgroundColor: colors.surface2 }]}
              >
                <Text style={[styles.modalCloseIconText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalFormScroll} keyboardShouldPersistTaps="handled">
              {/* Customer Photo Picker */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <TouchableOpacity onPress={handlePickCustomerPhoto} activeOpacity={0.8}>
                  <AvatarBadge
                    name={editName || customer.name}
                    imageUrl={editAvatarUrl}
                    size={56}
                    borderRadius={28}
                    isDarkMode={isDarkMode}
                  />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                  <TouchableOpacity onPress={handlePickCustomerPhoto} activeOpacity={0.7}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.brandPrimary }}>
                      {editAvatarUrl ? 'Change Customer Photo' : 'Set Customer Photo'}
                    </Text>
                  </TouchableOpacity>
                  {editAvatarUrl ? (
                    <TouchableOpacity onPress={() => setEditAvatarUrl(undefined)} activeOpacity={0.7}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#EF4444', marginTop: 4 }}>
                        Remove Photo
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              {/* Customer Name */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>CUSTOMER NAME *</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="e.g. Ramesh Kumar"
                  placeholderTextColor={colors.inkTertiary}
                />
              </View>

              {/* Phone Number */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>PHONE NUMBER</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor={colors.inkTertiary}
                  keyboardType="phone-pad"
                />
              </View>

              {/* Shop / Business Name */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>SHOP / BUSINESS NAME</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                  value={editShop}
                  onChangeText={setEditShop}
                  placeholder="e.g. Kumar General Store"
                  placeholderTextColor={colors.inkTertiary}
                />
              </View>

              {/* Notes */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>NOTES</Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    styles.modalNotesInput,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary },
                  ]}
                  value={editNotes}
                  onChangeText={setEditNotes}
                  placeholder="e.g. Regular wholesale customer, daily milk supply"
                  placeholderTextColor={colors.inkTertiary}
                  multiline
                />
              </View>
            </ScrollView>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalCancelBtn,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                ]}
                onPress={() => setShowEditCustomerModal(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalCancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalSaveBtn,
                  { backgroundColor: colors.brandPrimary },
                  isSavingCustomer && styles.modalSaveBtnDisabled,
                ]}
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

      {/* Customer Receipt / Bill Photo Gallery Modal */}
      <Modal
        visible={showBillsGallery}
        animationType="slide"
        transparent
        onRequestClose={() => setShowBillsGallery(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: colors.surface1,
                borderColor: themeMode === 'pastel' ? '#7DD3FC' : colors.borderSubtle,
                borderWidth: 1,
                maxHeight: '82%',
                overflow: 'hidden',
              },
            ]}
          >
            <PastelBackdrop />
            <View style={[styles.modalHeaderRow, { borderBottomColor: colors.borderSubtle, paddingBottom: 10 }]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>
                  🖼️ Receipts & Bills
                </Text>
                <Text style={{ fontSize: 12, color: colors.inkSecondary, marginTop: 2 }}>
                  {customer?.name || 'Customer'} • {billItems.length} attachment{billItems.length === 1 ? '' : 's'}
                </Text>
              </View>
              {billItems.length > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: colors.surface2,
                    borderRadius: 10,
                    padding: 2,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    marginRight: 8,
                  }}
                >
                  {(['grid', 'list'] as const).map((mode) => {
                    const active = billsViewMode === mode;
                    return (
                      <TouchableOpacity
                        key={mode}
                        onPress={() => setBillsViewMode(mode)}
                        activeOpacity={0.75}
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: 8,
                          backgroundColor: active ? colors.brandPrimary : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: active ? '#FFFFFF' : colors.inkSecondary,
                          }}
                        >
                          {mode === 'grid' ? '⊞ Grid' : '☰ List'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              <TouchableOpacity
                onPress={() => setShowBillsGallery(false)}
                style={[styles.modalCloseIconBtn, { backgroundColor: colors.surface2 }]}
              >
                <Text style={[styles.modalCloseIconText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {loadingBills ? (
              <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={colors.brandPrimary} />
              </View>
            ) : billItems.length === 0 ? (
              <View style={{ paddingVertical: 32, alignItems: 'center', paddingHorizontal: 16 }}>
                <Text style={{ fontSize: 30, marginBottom: 8 }}>🧾</Text>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.inkPrimary, marginBottom: 4 }}>
                  No Bill Photos Yet
                </Text>
                <Text style={{ fontSize: 12.5, color: colors.inkSecondary, textAlign: 'center', lineHeight: 18 }}>
                  Attach receipts or invoices when adding or editing transactions to view them all here.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 12 }}>
                {billsViewMode === 'grid' ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {billItems.map(({ attachment, tx }) => {
                      const isPdf = attachment.mimeType === 'application/pdf';
                      const dateLabel = new Date(tx.transactionDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: '2-digit',
                      });
                      return (
                        <TouchableOpacity
                          key={attachment.id}
                          style={{
                            width: '48%',
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                            backgroundColor: colors.surface2,
                            overflow: 'hidden',
                          }}
                          activeOpacity={0.8}
                          onPress={() =>
                            setPreviewAttachment({
                              uri: attachment.localUri,
                              mimeType: attachment.mimeType,
                              fileName: isPdf ? 'Invoice (PDF)' : formatReceiptFileName(tx.note, tx.transactionDate),
                              fileSize: attachment.fileSize,
                            })
                          }
                        >
                          {isPdf ? (
                            <View
                              style={{
                                height: 110,
                                justifyContent: 'center',
                                alignItems: 'center',
                                backgroundColor: colors.brandTint,
                              }}
                            >
                              <Text style={{ fontSize: 28 }}>📄</Text>
                              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.brandPrimary, marginTop: 4 }}>
                                PDF Invoice
                              </Text>
                            </View>
                          ) : (
                            <Image
                              source={{ uri: attachment.localUri }}
                              style={{ width: '100%', height: 110, backgroundColor: colors.surface2 }}
                              resizeMode="cover"
                            />
                          )}
                          <View style={{ padding: 8 }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.inkPrimary }}>
                              {privacyMode ? '₹••••' : formatCurrency(tx.amount)}
                            </Text>
                            {(() => {
                              const billMeta = extractTransactionMetaFromNote(tx.note);
                              return (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
                                  {billMeta.paymentApp ? <PaymentAppIcon id={billMeta.paymentApp} size={13} /> : null}
                                  <Text style={{ fontSize: 11, color: colors.inkSecondary, flex: 1 }} numberOfLines={1}>
                                    {billMeta.cleanText || (tx.type === 'gave' ? 'You Gave' : 'You Got')}
                                  </Text>
                                </View>
                              );
                            })()}
                            <Text style={{ fontSize: 10.5, color: colors.inkTertiary, marginTop: 2 }}>
                              {dateLabel}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {billItems.map(({ attachment, tx }) => {
                      const isPdf = attachment.mimeType === 'application/pdf';
                      const isGave = tx.type === 'gave';
                      const dateLabel = new Date(tx.transactionDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: '2-digit',
                      });
                      return (
                        <TouchableOpacity
                          key={attachment.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            padding: 10,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                            backgroundColor: colors.surface2,
                            gap: 12,
                          }}
                          activeOpacity={0.8}
                          onPress={() =>
                            setPreviewAttachment({
                              uri: attachment.localUri,
                              mimeType: attachment.mimeType,
                              fileName: isPdf ? 'Invoice (PDF)' : formatReceiptFileName(tx.note, tx.transactionDate),
                              fileSize: attachment.fileSize,
                            })
                          }
                        >
                          {isPdf ? (
                            <View
                              style={{
                                width: 54,
                                height: 54,
                                borderRadius: 10,
                                justifyContent: 'center',
                                alignItems: 'center',
                                backgroundColor: colors.brandTint,
                              }}
                            >
                              <Text style={{ fontSize: 22 }}>📄</Text>
                            </View>
                          ) : (
                            <Image
                              source={{ uri: attachment.localUri }}
                              style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: colors.surface1 }}
                              resizeMode="cover"
                            />
                          )}
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.inkPrimary }}>
                              {privacyMode ? '₹••••' : formatCurrency(tx.amount)}
                            </Text>
                            {(() => {
                              const billMeta = extractTransactionMetaFromNote(tx.note);
                              return (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 }}>
                                  {billMeta.paymentApp ? <PaymentAppIcon id={billMeta.paymentApp} size={14} /> : null}
                                  <Text style={{ fontSize: 12, color: colors.inkSecondary, flex: 1 }} numberOfLines={1}>
                                    {billMeta.cleanText || (isGave ? 'You Gave' : 'You Got')}
                                  </Text>
                                </View>
                              );
                            })()}
                            <Text style={{ fontSize: 11, color: colors.inkTertiary, marginTop: 2 }}>
                              {dateLabel} • {isPdf ? 'PDF Invoice' : 'Receipt Photo'}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 18, color: colors.inkTertiary, fontWeight: '600' }}>›</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <AttachmentPreviewModal
        visible={Boolean(previewAttachment)}
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Share Statement Modal (WhatsApp, Telegram & Organized PDF) */}
      <ShareStatementModal
        visible={showShareModal}
        customer={customer}
        transactions={sortedTransactions}
        ownerName={profile?.displayName}
        initialFilter={filterState}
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
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  // 1. Customer Identity Header
  identityHeader: {
    marginBottom: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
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
  identityTopBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerShareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  customerName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  editCustomerChip: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  metaBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metaBadgeEmpty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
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
  quickNavScroll: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
    paddingTop: 10,
  },
  quickNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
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
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  calculatedMilestoneBannerText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.25,
  },
  undoCalculatedTag: {
    backgroundColor: '#FDE68A',
    width: 17,
    height: 17,
    borderRadius: 8.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoCalculatedTagText: {
    fontSize: 10,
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
    borderTopLeftRadius: 0,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 0,
  },
  btnReceived: {
    backgroundColor: '#10B981',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 16,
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

  // Minimal WhatsApp-style Edited label
  editedTag: {
    marginLeft: 6,
    paddingHorizontal: 2,
    paddingVertical: 1,
  },
  editedTagText: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#64748B',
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
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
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
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalSaveBtn: {
    flex: 1.6,
    height: 46,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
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
