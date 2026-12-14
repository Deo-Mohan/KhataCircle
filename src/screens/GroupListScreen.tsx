/**
 * KhataCircle — Groups List Screen
 * Catalog of active shared expense groups, category badges,
 * member counts, and quick group creation.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  RefreshControl,
  Platform,
  Alert,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useGroupsList } from '../hooks/useGroupsList';
import { OfflineBanner } from '../components/OfflineBanner';
import { PrivacyAmount } from '../components/PrivacyAmount';
import { EmptyStateView } from '../components/EmptyStateView';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { Group } from '../types/index';
import { SlideActionCard } from '../components/SlideActionCard';
import { ConfirmDeleteWithPinModal } from '../components/ConfirmDeleteWithPinModal';
import { GroupListSkeleton } from '../components/LoadingSkeleton';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { formatCurrency } from '../utils/money';
import { useTabRevealTransition } from '../hooks/useTabRevealTransition';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MainTabs'>;

const CATEGORY_ICONS: Record<string, string> = {
  flatmates: '🏡',
  trip: '✈️',
  food: '🍕',
  office: '💼',
  family: '👨‍👩‍👦',
  other: '✨',
};

export interface GroupListScreenProps {
  forceSkeleton?: boolean;
  transitionTick?: number;
}

export const GroupListScreen: React.FC<GroupListScreenProps> = ({
  forceSkeleton = false,
  transitionTick = 0,
}) => {
  const navigation = useNavigation<NavProp>();
  const { app, isDarkMode, themeMode, colors, privacyMode, t } = useApp();
  const {
    groups,
    pendingGroupIds,
    groupSpendingMap,
    totalActiveSpending,
    isLoading,
    isRefreshing,
    reload,
  } = useGroupsList();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 8);

  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);

  const { showSkeleton, revealKey, contentFade } = useTabRevealTransition(
    isLoading,
    isRefreshing,
    forceSkeleton,
    transitionTick
  );

  const handlePinGroup = async (group: Group) => {
    if (!app) return;
    try {
      await app.groupRepo.togglePinGroup(group.id);
      await reload();
    } catch (err: unknown) {
      Alert.alert('Pin Limit', err instanceof Error ? err.message : 'Failed to pin group');
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!app || !groupToDelete) return;
    await app.groupRepo.deleteGroup(groupToDelete.id);
    await reload();
  };

  const sortedGroups = React.useMemo(() => {
    return [...groups].sort((a, b) => {
      const aPin = a.isPinned ? 1 : 0;
      const bPin = b.isPinned ? 1 : 0;
      if (bPin !== aPin) return bPin - aPin;
      return 0;
    });
  }, [groups]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      {showSkeleton ? (
        <GroupListSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      ) : (
        <Animated.View style={[styles.flatList, { opacity: contentFade }]}>
          <FlatList
            style={styles.flatList}
            data={sortedGroups}
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
            contentContainerStyle={[styles.listContent, { paddingBottom: 85 + bottomInset }]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            ListHeaderComponent={
              <>
                <View style={styles.header}>
                  <View>
                    <Text
                      style={[
                        styles.headerTitle,
                        { color: colors.inkPrimary, fontFamily: 'Fraunces_700Bold' },
                      ]}
                    >
                      Active Groups
                    </Text>
                    <Text style={[styles.headerSubtitle, { color: colors.inkTertiary }]}>
                      <AnimatedNumber
                        value={groups.length}
                        duration={480}
                        triggerKey={revealKey}
                        style={[styles.headerSubtitle, { color: colors.inkTertiary }]}
                      />{' '}
                      {groups.length === 1 ? 'group' : 'groups'} sharing expenses
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <TouchableOpacity
                      style={[
                        styles.connectLink,
                        {
                          backgroundColor: colors.surface2,
                          borderColor: colors.borderSubtle,
                          paddingHorizontal: 10,
                        },
                      ]}
                      onPress={() => navigation.navigate('UnifiedRecycleBin')}
                      activeOpacity={0.7}
                    >
                      <Text style={{ fontSize: 14 }}>🗑️</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.connectLink,
                        {
                          backgroundColor: colors.brandTint,
                          borderColor: colors.brandPrimary,
                        },
                      ]}
                      onPress={() => navigation.navigate('JoinCircle')}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.connectLinkText, { color: colors.brandPrimary }]}>
                        + Join Circle
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Groups Summary Card (with animated numbers) */}
                <View
                  style={[
                    styles.summaryCard,
                    {
                      backgroundColor: colors.surface1,
                      borderColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.summaryCol}>
                    <Text style={[styles.summaryLabel, { color: colors.inkTertiary }]}>ACTIVE CIRCLES</Text>
                    <AnimatedNumber
                      value={groups.length}
                      duration={520}
                      triggerKey={revealKey}
                      style={[styles.summaryCount, { color: colors.inkPrimary, fontFamily: 'Fraunces_700Bold' }]}
                    />
                  </View>

                  <View style={[styles.summaryDivider, { backgroundColor: colors.borderSubtle }]} />

                  <View style={styles.summaryCol}>
                    <Text style={[styles.summaryLabel, { color: colors.inkTertiary }]}>ACTIVE CYCLE SPEND</Text>
                    <PrivacyAmount
                      privacyMode={privacyMode}
                      showHint
                      hintColor={colors.inkTertiary}
                      style={[styles.summarySpend, { color: colors.brandPrimary, fontFamily: 'Fraunces_700Bold' }]}
                    >
                      <AnimatedNumber
                        value={totalActiveSpending}
                        formatter={(v) => formatCurrency(v)}
                        duration={650}
                        triggerKey={revealKey}
                        style={[styles.summarySpend, { color: colors.brandPrimary, fontFamily: 'Fraunces_700Bold' }]}
                      />
                    </PrivacyAmount>
                  </View>
                </View>
              </>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <EmptyStateView
                  imageSource={require('../../assets/empty-groups.png')}
                  title={t('groups.emptyTitle')}
                  description={t('groups.emptyDesc')}
                  actionLabel={t('groups.create')}
                  onAction={() => navigation.navigate('CreateGroup')}
                />
              </View>
            }
            renderItem={({ item, index }) => {
              const icon = CATEGORY_ICONS[item.category] || '✨';
              const activeSpend = groupSpendingMap[item.id] || 0;
              const isPendingApproval = pendingGroupIds.has(item.id);
              const pastelIconBg = ['#EDE9FE', '#FFEDD5', '#CCFBF1', '#E0F2FE'][index % 4];

              return (
                <SlideActionCard
                  isPinned={item.isPinned}
                  onPin={() => handlePinGroup(item)}
                  onDelete={() => setGroupToDelete(item)}
                >
                  <TouchableOpacity
                    style={[
                      styles.groupCard,
                      {
                        backgroundColor: colors.surface1,
                        borderColor: item.isPinned ? '#EF4444' : colors.borderSubtle,
                      },
                      item.isPinned && styles.groupCardPinned,
                    ]}
                    onPress={() => navigation.navigate('GroupWorkspace', { groupId: item.id })}
                    activeOpacity={1}
                  >
                    <View
                      style={[
                        styles.iconCircle,
                        isDarkMode && styles.iconCircleDark,
                        themeMode === 'pastel' && { backgroundColor: pastelIconBg, borderColor: 'transparent' },
                      ]}
                    >
                      <Text style={styles.icon}>{icon}</Text>
                    </View>

                    <View style={styles.groupInfo}>
                      <View style={styles.groupHeaderRow}>
                        <Text
                          style={[styles.groupTitle, { color: colors.inkPrimary }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                      </View>
                      <Text style={[styles.categorySub, isPendingApproval && { color: '#D97706', fontWeight: '600' }]}>
                        {isPendingApproval
                          ? t('groups.verificationPending')
                          : `${item.category.charAt(0).toUpperCase() + item.category.slice(1)} • ${t('groups.activeCycle')}`}
                      </Text>
                      {item.description ? (
                        <Text style={styles.groupDesc} numberOfLines={1}>
                          {item.description}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.groupAmountCol}>
                      {isPendingApproval ? (
                        <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309', letterSpacing: 0.4 }}>
                            {t('groups.pending')}
                          </Text>
                        </View>
                      ) : (
                        <>
                          <PrivacyAmount privacyMode={privacyMode} style={styles.groupSpendAmount}>
                            <Text style={styles.groupSpendAmount}>{formatCurrency(activeSpend)}</Text>
                          </PrivacyAmount>
                          <Text style={styles.groupSpendLabel}>{t('groups.cycleSpend')}</Text>
                        </>
                      )}
                    </View>

                    <Text style={styles.chevron}>›</Text>
                  </TouchableOpacity>
                </SlideActionCard>
              );
            }}
          />
        </Animated.View>
      )}

      {/* Secure Group Deletion Confirmation Modal */}
      <ConfirmDeleteWithPinModal
        visible={Boolean(groupToDelete)}
        itemType="group"
        itemTitle={groupToDelete?.title || ''}
        onConfirm={handleConfirmDeleteGroup}
        onClose={() => setGroupToDelete(null)}
      />

      {/* Floating Create Group CTA */}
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
          style={[styles.createGroupBtn, { backgroundColor: colors.brandPrimary, shadowColor: colors.brandPrimary }]}
          onPress={() => navigation.navigate('CreateGroup')}
          activeOpacity={0.85}
        >
          <Text style={[styles.createGroupBtnText, { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' }]}>
            {t('groups.create')}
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
  containerDark: {
    backgroundColor: '#090D16',
  },
  textDark: {
    color: '#F8FAFC',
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  connectLink: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  connectLinkDark: {
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
    borderColor: '#4F46E5',
  },
  connectLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  connectLinkTextDark: {
    color: '#A5B4FC',
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  summaryCardDark: {
    backgroundColor: '#111827',
    borderColor: '#1E293B',
  },
  summaryCol: {
    flex: 1,
    gap: 4,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#64748B',
  },
  summaryCount: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  summarySpend: {
    fontSize: 20,
    fontWeight: '900',
    color: '#4F46E5',
  },
  summaryDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 14,
  },
  summaryDividerDark: {
    backgroundColor: '#1E293B',
  },
  groupCard: {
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
  groupCardPinned: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  groupCardDark: {
    backgroundColor: '#111827',
    borderColor: '#1E293B',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconCircleDark: {
    backgroundColor: '#1F2937',
  },
  icon: {
    fontSize: 20,
  },
  groupInfo: {
    flex: 1,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  categorySub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  groupDesc: {
    fontSize: 11.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  groupAmountCol: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  groupSpendAmount: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#4F46E5',
  },
  groupSpendLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: '#94A3B8',
    marginTop: 2,
  },
  chevron: {
    fontSize: 22,
    color: '#94A3B8',
    marginLeft: 8,
  },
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
  createGroupBtn: {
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
  createGroupBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
