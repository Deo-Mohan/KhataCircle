/**
 * KhataCircle — Personal Khata Customer List
 * Modern premium fintech design with:
 * 1. Hero Net Position Card (dynamic semantic gradient & corner SVG geometry)
 * 2. Integrated Search Bar & Tactile Filter Chips
 * 3. Compact, information-dense customer ledger rows with direction indicators
 * 4. 100% fluid, responsive vertical scrolling (all headers inside FlatList)
 * 5. Pinned bottom + ADD NEW CUSTOMER action button
 */

import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  RefreshControl,
  Platform,
  Alert,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCustomersList } from '../hooks/useCustomersList';
import { formatCurrency, formatPersonalBalance } from '../utils/money';
import { OfflineBanner } from '../components/OfflineBanner';
import { PrivacyAmount } from '../components/PrivacyAmount';
import { EmptyStateView } from '../components/EmptyStateView';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { ArrowGaveIcon, ArrowReceivedIcon } from '../components/svg/LedgerIcons';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { Customer } from '../types/index';
import { SlideActionCard } from '../components/SlideActionCard';
import { ConfirmDeleteWithPinModal } from '../components/ConfirmDeleteWithPinModal';
import { PersonalKhataSkeleton } from '../components/LoadingSkeleton';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { useTabRevealTransition } from '../hooks/useTabRevealTransition';
import { AvatarBadge } from '../components/AvatarBadge';
import { shouldShowBackupNudge, dismissBackupNudge } from '../utils/backupNudge';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MainTabs'>;

export interface CustomerListScreenProps {
  forceSkeleton?: boolean;
  transitionTick?: number;
}

export const CustomerListScreen: React.FC<CustomerListScreenProps> = ({
  forceSkeleton = false,
  transitionTick = 0,
}) => {
  const navigation = useNavigation<NavProp>();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);

  const { customers, totalGet, totalPay, netBalance, isLoading, isRefreshing, reload } =
    useCustomersList();

  const { app, isDarkMode, themeMode, colors, privacyMode, t } = useApp();
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [showCashflowCard, setShowCashflowCard] = useState(true);
  const [backupNudge, setBackupNudge] = useState<{ show: boolean; daysSinceBackup: number | null }>({
    show: false,
    daysSinceBackup: null,
  });
  const [monthCashflow, setMonthCashflow] = useState<{ totalGave: number; totalGot: number }>({
    totalGave: 0,
    totalGot: 0,
  });

  const loadMonthCashflow = useCallback(async () => {
    if (!app) return;
    try {
      const [cf, cashflowPref, nudge] = await Promise.all([
        app.transactionRepo.getCurrentMonthCashflow(),
        app.secureStorage.get('kc_pref_show_monthly_cashflow'),
        shouldShowBackupNudge(app.secureStorage, customers.length > 0),
      ]);
      setMonthCashflow(cf);
      setShowCashflowCard(cashflowPref !== 'false');
      setBackupNudge(nudge);
    } catch {
      // ignore
    }
  }, [app, customers.length]);

  useEffect(() => {
    void loadMonthCashflow();
  }, [loadMonthCashflow, customers.length]);

  useFocusEffect(
    useCallback(() => {
      void loadMonthCashflow();
    }, [loadMonthCashflow])
  );

  const { showSkeleton, revealKey, contentFade } = useTabRevealTransition(
    isLoading,
    isRefreshing,
    forceSkeleton,
    transitionTick
  );

  const handlePinCustomer = async (cust: Customer) => {
    if (!app) return;
    try {
      await app.customerRepo.togglePinCustomer(cust.id);
      await reload();
    } catch (err: unknown) {
      Alert.alert('Pin Limit', err instanceof Error ? err.message : 'Failed to pin customer');
    }
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!app || !customerToDelete) return;
    await app.customerRepo.deleteCustomer(customerToDelete.id);
    await reload();
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'get' | 'pay' | 'settled'>('all');

  const filteredCustomers = customers
    .filter((c) => {
      const matchesSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        (c.defaultShopName &&
          c.defaultShopName.toLowerCase().includes(searchQuery.toLowerCase().trim()));

      if (!matchesSearch) return false;

      if (filterType === 'get') return c.currentNetBalance > 0;
      if (filterType === 'pay') return c.currentNetBalance < 0;
      if (filterType === 'settled') return c.currentNetBalance === 0;
      return true;
    })
    .sort((a, b) => {
      const aPin = a.isPinned ? 1 : 0;
      const bPin = b.isPinned ? 1 : 0;
      if (bPin !== aPin) return bPin - aPin;
      return 0;
    });

  const isNetReceive = netBalance > 0;
  const isNetPay = netBalance < 0;
  const cornerVariant = isNetReceive ? 'receive' : isNetPay ? 'pay' : 'brand';

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      {showSkeleton ? (
        <PersonalKhataSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      ) : (
        <Animated.View style={[styles.flatList, { opacity: contentFade }]}>
          <FlatList
            style={styles.flatList}
            data={filteredCustomers}
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
            contentContainerStyle={[styles.listContent, { paddingBottom: 85 + bottomInset }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            ListHeaderComponent={
              <>
                {/* 1. HERO NET POSITION CARD */}
                <View
                  style={[
                    styles.heroCard,
                    isDarkMode
                      ? {
                          backgroundColor:
                            themeMode === 'dim'
                              ? isNetReceive
                                ? '#1B2220'
                                : isNetPay
                                ? '#241D1E'
                                : colors.surface1
                              : isNetReceive
                              ? '#0F241D'
                              : isNetPay
                              ? '#261419'
                              : colors.surface1,
                          borderColor:
                            themeMode === 'dim'
                              ? colors.borderSubtle
                              : isNetReceive
                              ? '#1E4638'
                              : isNetPay
                              ? '#4A2029'
                              : colors.borderSubtle,
                        }
                      : isNetReceive
                      ? styles.heroCardReceive
                      : isNetPay
                      ? styles.heroCardPay
                      : styles.heroCardNeutral,
                  ]}
                >
                  {/* Corner SVG Organic Rings */}
                  <DecorativeCorner variant={cornerVariant} size={150} position="top-right" />

                  <View style={styles.heroContent}>
                    <View style={styles.heroTopRow}>
                      <Text style={[styles.heroLabel, { color: colors.inkTertiary }]}>NET POSITION</Text>
                      <View
                        style={[
                          styles.heroBadge,
                          isNetReceive
                            ? { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary }
                            : isNetPay
                            ? { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary }
                            : styles.heroBadgeNeutral,
                        ]}
                      >
                        <Text
                          style={[
                            styles.heroBadgeText,
                            isNetReceive
                              ? { color: colors.assetPrimary }
                              : isNetPay
                              ? { color: colors.liabilityPrimary }
                              : styles.heroBadgeTextNeutral,
                          ]}
                        >
                          {isNetReceive
                            ? t('khata.receive')
                            : isNetPay
                            ? t('khata.pay')
                            : t('khata.settled')}
                        </Text>
                      </View>
                    </View>

                    <PrivacyAmount
                      privacyMode={privacyMode}
                      showHint
                      hintColor={colors.inkTertiary}
                      style={[
                        styles.heroAmount,
                        { fontFamily: 'Fraunces_700Bold' },
                        isNetReceive
                          ? styles.textReceive
                          : isNetPay
                          ? styles.textPay
                          : { color: colors.inkPrimary },
                      ]}
                    >
                      <AnimatedNumber
                        value={Math.abs(netBalance)}
                        formatter={(v) => formatCurrency(v)}
                        duration={650}
                        triggerKey={revealKey}
                        style={[
                          styles.heroAmount,
                          { fontFamily: 'Fraunces_700Bold' },
                          isNetReceive
                            ? styles.textReceive
                            : isNetPay
                            ? styles.textPay
                            : { color: colors.inkPrimary },
                        ]}
                      />
                    </PrivacyAmount>
                    <HandDrawnUnderline
                      width={125}
                      height={7}
                      color={
                        isNetReceive
                          ? colors.assetPrimary
                          : isNetPay
                          ? colors.liabilityPrimary
                          : colors.brandPrimary
                      }
                      opacity={0.7}
                      style={{ marginTop: 2, marginBottom: 8 }}
                    />

                    {/* Split Summary Columns */}
                    <View
                      style={[
                        styles.twoColumnMetrics,
                        isDarkMode && { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      ]}
                    >
                      <View style={styles.metricColumn}>
                        <View style={styles.metricLabelRow}>
                          <ArrowReceivedIcon size={14} color="#059669" />
                          <Text style={[styles.columnLabel, { color: colors.inkTertiary }]}>{t('khata.youWillReceive')}</Text>
                        </View>
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          style={[styles.columnAmount, styles.textReceive]}
                        >
                          <AnimatedNumber
                            value={totalGet}
                            formatter={(v) => formatCurrency(v)}
                            duration={600}
                            triggerKey={revealKey}
                            style={[styles.columnAmount, styles.textReceive]}
                          />
                        </PrivacyAmount>
                      </View>

                      <View style={[styles.columnDivider, { backgroundColor: colors.borderSubtle }]} />

                      <View style={styles.metricColumn}>
                        <View style={styles.metricLabelRow}>
                          <ArrowGaveIcon size={14} color="#DC2626" />
                          <Text style={[styles.columnLabel, { color: colors.inkTertiary }]}>{t('khata.youWillPay')}</Text>
                        </View>
                        <PrivacyAmount
                          privacyMode={privacyMode}
                          style={[styles.columnAmount, styles.textPay]}
                        >
                          <AnimatedNumber
                            value={totalPay}
                            formatter={(v) => formatCurrency(v)}
                            duration={600}
                            triggerKey={revealKey}
                            style={[styles.columnAmount, styles.textPay]}
                          />
                        </PrivacyAmount>
                      </View>
                    </View>
                  </View>
                </View>

                {/* 1B. MONTHLY CASHFLOW SUMMARY PILL */}
                {showCashflowCard && (monthCashflow.totalGave > 0 || monthCashflow.totalGot > 0) && (() => {
                  const netMonth = monthCashflow.totalGot - monthCashflow.totalGave;
                  const netSign = netMonth >= 0 ? '+' : '-';
                  return (
                    <View
                      style={[
                        styles.monthPill,
                        {
                          backgroundColor: themeMode === 'pastel' ? '#FFFBEB' : colors.surface1,
                          borderColor: themeMode === 'pastel' ? '#FCD34D' : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.monthPillLabel, { color: colors.inkTertiary }]}>
                        {t('khata.thisMonth')}
                      </Text>
                      <View style={styles.monthPillValues}>
                        <Text style={[styles.monthPillItem, { color: colors.liabilityPrimary }]}>
                          {t('khata.gave')}{' '}
                          <PrivacyAmount privacyMode={privacyMode} style={{ color: colors.liabilityPrimary, fontWeight: '800', fontSize: 12 }}>
                            {formatCurrency(monthCashflow.totalGave)}
                          </PrivacyAmount>
                        </Text>
                        <Text style={{ color: colors.inkTertiary, fontSize: 11 }}>•</Text>
                        <Text style={[styles.monthPillItem, { color: colors.assetPrimary }]}>
                          {t('khata.got')}{' '}
                          <PrivacyAmount privacyMode={privacyMode} style={{ color: colors.assetPrimary, fontWeight: '800', fontSize: 12 }}>
                            {formatCurrency(monthCashflow.totalGot)}
                          </PrivacyAmount>
                        </Text>
                        <Text style={{ color: colors.inkTertiary, fontSize: 11 }}>•</Text>
                        <Text
                          style={[
                            styles.monthPillItem,
                            { color: netMonth >= 0 ? colors.assetPrimary : colors.liabilityPrimary },
                          ]}
                        >
                          {t('khata.net')}{' '}
                          <PrivacyAmount
                            privacyMode={privacyMode}
                            style={{
                              color: netMonth >= 0 ? colors.assetPrimary : colors.liabilityPrimary,
                              fontWeight: '800',
                              fontSize: 12,
                            }}
                          >
                            {netSign}
                            {formatCurrency(Math.abs(netMonth))}
                          </PrivacyAmount>
                        </Text>
                      </View>
                    </View>
                  );
                })()}

                {/* 1C. 30-DAY LOCAL BACKUP SAFETY NUDGE */}
                {backupNudge.show && (
                  <View
                    style={[
                      styles.backupNudgeCard,
                      {
                        backgroundColor: isDarkMode ? colors.accentYellowBg : '#FFFBEB',
                        borderColor: isDarkMode ? colors.accentYellow : '#FDE68A',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={[
                          styles.backupNudgeTitle,
                          { color: isDarkMode ? colors.accentYellow : '#92400E' },
                        ]}
                      >
                        🛡️ Backup Safety Reminder
                      </Text>
                      <Text
                        style={[
                          styles.backupNudgeSub,
                          { color: isDarkMode ? colors.inkSecondary : '#B45309' },
                        ]}
                      >
                        {backupNudge.daysSinceBackup !== null
                          ? `Last backup was ${backupNudge.daysSinceBackup} days ago. Save a local copy.`
                          : 'No backup saved yet. Keep a safe copy of your offline ledger.'}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <TouchableOpacity
                        style={[
                          styles.backupNudgeBtn,
                          { backgroundColor: colors.brandPrimary },
                        ]}
                        onPress={() => navigation.navigate('BackupRecovery')}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.backupNudgeBtnText}>Back Up</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={async () => {
                          setBackupNudge({ show: false, daysSinceBackup: null });
                          if (app) await dismissBackupNudge(app.secureStorage);
                        }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: '700',
                            color: isDarkMode ? colors.inkSecondary : '#92400E',
                          }}
                        >
                          ✕
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* 2. SEARCH BAR & FILTER CHIPS */}
                <View style={styles.filterSection}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <View
                      style={[
                        styles.searchContainer,
                        {
                          backgroundColor: themeMode === 'pastel' ? '#F5F3FF' : colors.surface1,
                          borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
                          flex: 1,
                          marginBottom: 0,
                        },
                      ]}
                    >
                      <Text style={styles.searchIcon}>🔍</Text>
                      <TextInput
                        style={[styles.searchInput, { color: colors.inkPrimary }]}
                        placeholder={t('khata.searchPlaceholder')}
                        placeholderTextColor={colors.inkTertiary}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        clearButtonMode="while-editing"
                      />
                    </View>
                    <TouchableOpacity
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        borderWidth: 1,
                        backgroundColor: themeMode === 'pastel' ? '#FFE4E6' : colors.surface1,
                        borderColor: themeMode === 'pastel' ? '#FDA4AF' : colors.borderSubtle,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onPress={() => navigation.navigate('UnifiedRecycleBin')}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 17 }}>🗑️</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.chipsRow}>
                    <TouchableOpacity
                      style={[
                        styles.chip,
                        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                        filterType === 'all' && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                      ]}
                      onPress={() => setFilterType('all')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.inkSecondary },
                          filterType === 'all' && styles.chipTextActive,
                        ]}
                      >
                        {t('khata.filterAll')} (
                        <AnimatedNumber
                          value={customers.length}
                          duration={450}
                          triggerKey={revealKey}
                          style={[
                            styles.chipText,
                            { color: colors.inkSecondary },
                            filterType === 'all' && styles.chipTextActive,
                          ]}
                        />
                        )
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.chip,
                        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                        filterType === 'get' && { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary },
                      ]}
                      onPress={() => setFilterType('get')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.inkSecondary },
                          filterType === 'get' && { color: colors.assetPrimary },
                        ]}
                      >
                        {t('khata.filterReceive')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.chip,
                        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                        filterType === 'pay' && { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
                      ]}
                      onPress={() => setFilterType('pay')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.inkSecondary },
                          filterType === 'pay' && { color: colors.liabilityPrimary },
                        ]}
                      >
                        {t('khata.filterPay')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.chip,
                        { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                        filterType === 'settled' && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                      ]}
                      onPress={() => setFilterType('settled')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.inkSecondary },
                          filterType === 'settled' && styles.chipTextActive,
                        ]}
                      >
                        {t('khata.filterSettled')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Section Heading */}
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>CUSTOMER LEDGERS</Text>
                  <Text style={styles.sectionCount}>
                    <AnimatedNumber
                      value={filteredCustomers.length}
                      duration={450}
                      triggerKey={revealKey}
                      style={styles.sectionCount}
                    />{' '}
                    found
                  </Text>
                </View>
              </>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <EmptyStateView
                  icon="📖"
                  showPiggyBank={!searchQuery}
                  title={searchQuery ? 'No Customers Match' : t('khata.emptyTitle')}
                  description={
                    searchQuery
                      ? 'Try adjusting your search query or switching filter tabs.'
                      : t('khata.emptyDesc')
                  }
                  actionLabel={t('khata.addCustomer')}
                  onAction={() => navigation.navigate('AddCustomer')}
                />
              </View>
            }
            renderItem={({ item, index }) => {
              const formatted = formatPersonalBalance(item.currentNetBalance);
              const isReceive = formatted.direction === 'receive';
              const isPay = formatted.direction === 'pay';
              const pastelBorder = ['#6366F1', '#0D9488', '#F59E0B', '#E11D48'][index % 4];
              const amountStyle = [
                styles.balanceAmount,
                isReceive
                  ? { color: colors.assetPrimary }
                  : isPay
                  ? { color: colors.liabilityPrimary }
                  : { color: colors.inkTertiary },
              ];

              return (
                <SlideActionCard
                  isPinned={item.isPinned}
                  onPin={() => handlePinCustomer(item)}
                  onDelete={() => setCustomerToDelete(item)}
                >
                  <TouchableOpacity
                    style={[
                      styles.customerRow,
                      {
                        backgroundColor: colors.surface1,
                        borderColor: item.isPinned ? '#EF4444' : colors.borderSubtle,
                      },
                      themeMode === 'pastel' && !item.isPinned && { borderLeftWidth: 4, borderLeftColor: pastelBorder },
                      item.isPinned && styles.customerRowPinned,
                    ]}
                    onPress={() => navigation.navigate('CustomerDetail', { customerId: item.id })}
                    activeOpacity={1}
                  >
                    <AvatarBadge
                      name={item.name}
                      imageUrl={item.avatarUrl}
                      size={44}
                      borderRadius={22}
                      isDarkMode={isDarkMode}
                      style={{ marginRight: 12 }}
                    />

                    <View style={styles.customerInfo}>
                      <Text style={[styles.customerName, { color: colors.inkPrimary }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      {item.defaultShopName ? (
                        <Text style={styles.shopName} numberOfLines={1}>
                          🏪 {item.defaultShopName}
                        </Text>
                      ) : item.phoneNumber ? (
                        <Text style={styles.phoneText} numberOfLines={1}>
                          📞 {item.phoneNumber}
                        </Text>
                      ) : (
                        <Text style={styles.phoneText}>Personal Ledger</Text>
                      )}
                    </View>

                    <View style={styles.balanceCol}>
                      <PrivacyAmount privacyMode={privacyMode} style={amountStyle}>
                        <Text style={amountStyle}>
                          {formatCurrency(formatted.amountRupees)}
                        </Text>
                      </PrivacyAmount>
                      <View
                        style={[
                          styles.tagDirection,
                          isReceive
                            ? { backgroundColor: colors.assetBg }
                            : isPay
                            ? { backgroundColor: colors.liabilityBg }
                            : { backgroundColor: colors.surface2 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tagDirectionText,
                            isReceive
                              ? { color: colors.assetPrimary }
                              : isPay
                              ? { color: colors.liabilityPrimary }
                              : { color: colors.inkTertiary },
                          ]}
                        >
                          {isReceive ? t('khata.youWillGet') : isPay ? t('khata.youWillPay') : t('khata.settledTag')}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                </SlideActionCard>
              );
            }}
          />
        </Animated.View>
      )}

      {/* Secure Customer Delete Confirmation Modal */}
      <ConfirmDeleteWithPinModal
        visible={Boolean(customerToDelete)}
        itemType="customer"
        itemTitle={customerToDelete?.name || ''}
        onConfirm={handleConfirmDeleteCustomer}
        onClose={() => setCustomerToDelete(null)}
      />

      {/* 5. FLOATING ADD CUSTOMER CTA */}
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
        <TouchableOpacity
          style={[styles.addCustomerBtn, { backgroundColor: colors.brandPrimary, shadowColor: colors.brandPrimary }]}
          onPress={() => navigation.navigate('AddCustomer')}
          activeOpacity={0.85}
        >
          <Text style={[styles.addCustomerBtnText, { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' }]}>
            {t('khata.addCustomer')}
          </Text>
        </TouchableOpacity>
      </View>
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
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  centerLoading: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: 20,
  },

  // 1. Hero Net Position Card
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    marginBottom: 16,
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
  heroCardNeutral: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  heroContent: {
    padding: 18,
    zIndex: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#64748B',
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
  heroBadgeNeutral: {
    backgroundColor: '#F1F5F9',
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
  heroBadgeTextNeutral: {
    color: '#475569',
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginVertical: 4,
  },
  twoColumnMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  metricColumn: {
    flex: 1,
    alignItems: 'flex-start',
    paddingHorizontal: 4,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  columnLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
  },
  columnAmount: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  columnDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },

  // 2. Filter Section
  filterSection: {
    marginBottom: 14,
  },
  monthPill: {
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  monthPillLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  monthPillValues: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  monthPillItem: {
    fontSize: 12,
    fontWeight: '700',
  },
  backupNudgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  backupNudgeTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  backupNudgeSub: {
    fontSize: 11,
    marginTop: 2,
  },
  backupNudgeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 10,
  },
  backupNudgeBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  searchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '500',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  chipActiveGet: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  chipActivePay: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  chipTextActiveGet: {
    color: '#FFFFFF',
  },
  chipTextActivePay: {
    color: '#FFFFFF',
  },

  // Section Header
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#64748B',
  },
  sectionCount: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },

  // 3. Customer Row
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1.5,
  },
  customerRowPinned: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarReceive: {
    backgroundColor: '#D1FAE5',
  },
  avatarPay: {
    backgroundColor: '#FEE2E2',
  },
  avatarNeutral: {
    backgroundColor: '#F1F5F9',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
  },
  customerInfo: {
    flex: 1,
    marginRight: 10,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  shopName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  phoneText: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  balanceCol: {
    alignItems: 'flex-end',
  },
  balanceAmount: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  tagDirection: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  tagGet: {
    backgroundColor: '#ECFDF5',
  },
  tagPay: {
    backgroundColor: '#FEF2F2',
  },
  tagSettled: {
    backgroundColor: '#F1F5F9',
  },
  tagDirectionText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  // Semantic Colors
  textReceive: {
    color: '#059669',
  },
  textPay: {
    color: '#DC2626',
  },
  textNeutral: {
    color: '#334155',
  },

  // 5. Floating Bottom CTA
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
  addCustomerBtn: {
    backgroundColor: '#4F46E5',
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  addCustomerBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
