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
  ActivityIndicator,
  RefreshControl,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useGroupsList } from '../hooks/useGroupsList';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { useApp } from '../context/AppContext';
import { Group } from '../types/index';
import { SlideActionCard } from '../components/SlideActionCard';
import { ConfirmDeleteWithPinModal } from '../components/ConfirmDeleteWithPinModal';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MainTabs'>;

const CATEGORY_ICONS: Record<string, string> = {
  flatmates: '🏡',
  trip: '✈️',
  food: '🍕',
  office: '💼',
  family: '👨‍👩‍👦',
  other: '✨',
};

export const GroupListScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app } = useApp();
  const { groups, isLoading, isRefreshing, reload } = useGroupsList();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 8);

  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);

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
    <View style={styles.container}>
      <OfflineBanner />

      <FlatList
        style={styles.flatList}
        data={sortedGroups}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={reload} />}
        contentContainerStyle={[styles.listContent, { paddingBottom: 85 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Active Groups</Text>
              <Text style={styles.headerSubtitle}>
                {groups.length} {groups.length === 1 ? 'group' : 'groups'} sharing expenses
              </Text>
            </View>
            <TouchableOpacity
              style={styles.connectLink}
              onPress={() => navigation.navigate('JoinCircle')}
              activeOpacity={0.7}
            >
              <Text style={styles.connectLinkText}>+ Join Circle</Text>
            </TouchableOpacity>
          </View>
        }
        ListEmptyComponent={
          isLoading && !isRefreshing ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color="#4F46E5" />
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <EmptyStateView
                icon="👥"
                title="No Active Groups"
                description="Create a Group for flatmates, trips, or shared bills to automatically split expenses."
                actionLabel="+ Create New Group"
                onAction={() => navigation.navigate('CreateGroup')}
              />
            </View>
          )
        }
        renderItem={({ item }) => {
          const icon = CATEGORY_ICONS[item.category] || '✨';

          return (
            <SlideActionCard
              isPinned={item.isPinned}
              onPin={() => handlePinGroup(item)}
              onDelete={() => setGroupToDelete(item)}
            >
              <TouchableOpacity
                style={styles.groupCard}
                onPress={() => navigation.navigate('GroupWorkspace', { groupId: item.id })}
                activeOpacity={0.7}
              >
                <View style={styles.iconCircle}>
                  <Text style={styles.icon}>{icon}</Text>
                </View>

                <View style={styles.groupInfo}>
                  <View style={styles.groupHeaderRow}>
                    <Text style={styles.groupTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                  </View>
                  <Text style={styles.categorySub}>
                    {item.category.charAt(0).toUpperCase() + item.category.slice(1)} • Active Cycle
                  </Text>
                  {item.description ? (
                    <Text style={styles.groupDesc} numberOfLines={1}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>

                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            </SlideActionCard>
          );
        }}
      />

      {/* Secure Group Deletion Confirmation Modal */}
      <ConfirmDeleteWithPinModal
        visible={Boolean(groupToDelete)}
        itemType="group"
        itemTitle={groupToDelete?.title || ''}
        onConfirm={handleConfirmDeleteGroup}
        onClose={() => setGroupToDelete(null)}
      />

      {/* Floating Create Group CTA */}
      <View style={[styles.bottomBarContainer, { paddingBottom: bottomInset + 6 }]}>
        <TouchableOpacity
          style={styles.createGroupBtn}
          onPress={() => navigation.navigate('CreateGroup')}
          activeOpacity={0.85}
        >
          <Text style={styles.createGroupBtnText}>+ CREATE NEW GROUP</Text>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
  connectLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1.5,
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
