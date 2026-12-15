/**
 * KhataCircle — Connection Screen (Social Layer & Discovery)
 * Phase 4/5 implementation: Privacy-preserving user search, incoming/outgoing
 * connection requests, status tracking, and direct actions (Accept, Reject, Cancel, Block).
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { UserConnection } from '../types/index';
import { PublicUserDiscoveryResult } from '../services/UserConnectionService';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

export const ConnectionScreen: React.FC = () => {
  const { app, profile, isOnline } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<PublicUserDiscoveryResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [connections, setConnections] = useState<UserConnection[]>([]);
  const [activeTab, setActiveTab] = useState<'requests' | 'connected' | 'all'>('requests');
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const loadConnections = useCallback(async () => {
    if (!app || !profile) return;
    try {
      const all = await app.connectionRepo.getConnections(profile.id);
      setConnections(all);
    } catch (err) {
      console.warn('Failed to load connections:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, profile]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const handleSearch = async () => {
    if (!app || !searchQuery.trim()) return;
    setIsSearching(true);
    setHasSearched(true);
    try {
      const result = await app.userConnectionService.searchUserByEmail(searchQuery.trim());
      setSearchResult(result);
    } catch {
      setSearchResult(null);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSendRequest = async () => {
    if (!app || !profile || !searchResult) return;
    setActionLoadingId('search_send');
    try {
      await app.userConnectionService.sendConnectionRequest({
        requesterProfileId: profile.id,
        requesterName: profile.displayName || profile.googleEmail || 'KhataCircle User',
        targetEmail: searchResult.email,
        targetName: searchResult.displayName,
        targetAvatarUrl: searchResult.avatarUrl,
      });
      setSearchQuery('');
      setSearchResult(null);
      setHasSearched(false);
      await loadConnections();
      Alert.alert('Request Sent', `Connection request sent to ${searchResult.email}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send connection request';
      Alert.alert('Error', message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAccept = async (conn: UserConnection) => {
    if (!app || !profile) return;
    setActionLoadingId(conn.id);
    try {
      await app.userConnectionService.acceptConnection(conn.id, profile.id);
      await loadConnections();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to accept connection';
      Alert.alert('Error', message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (conn: UserConnection) => {
    if (!app) return;
    setActionLoadingId(conn.id);
    try {
      await app.userConnectionService.rejectConnection(conn.id);
      await loadConnections();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reject connection';
      Alert.alert('Error', message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancel = async (conn: UserConnection) => {
    if (!app) return;
    setActionLoadingId(conn.id);
    try {
      await app.userConnectionService.cancelRequest(conn.id);
      await loadConnections();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to cancel request';
      Alert.alert('Error', message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleBlock = async (conn: UserConnection) => {
    if (!app) return;
    setActionLoadingId(conn.id);
    try {
      await app.userConnectionService.blockUser(conn.id);
      await loadConnections();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to block user';
      Alert.alert('Error', message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Helper to check existing status of searched user
  const existingConn = searchResult
    ? connections.find((c) => c.targetEmail.toLowerCase() === searchResult.email.toLowerCase())
    : null;

  const filteredConnections = connections.filter((c) => {
    if (activeTab === 'requests') return c.status === 'pending';
    if (activeTab === 'connected') return c.status === 'accepted';
    return true; // 'all'
  });

  return (
    <View style={styles.container}>
      <OfflineBanner />

      {/* Privacy-Preserving User Search Section */}
      <View style={styles.searchSection}>
        <Text style={styles.sectionHeader}>Connect with Friends</Text>
        <Text style={styles.searchSubtitle}>
          Enter friend's Google email to send a private connection request.
        </Text>
        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="friend@gmail.com"
            placeholderTextColor={theme.colors.light.inkTertiary}
            value={searchQuery}
            onChangeText={(txt) => {
              setSearchQuery(txt);
              setHasSearched(false);
              setSearchResult(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity
            style={[styles.searchButton, !searchQuery.trim() && styles.searchButtonDisabled]}
            disabled={!searchQuery.trim() || isSearching}
            onPress={handleSearch}
          >
            {isSearching ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.searchButtonText}>Search</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Search Result Card */}
        {hasSearched && (
          <View style={styles.searchResultContainer}>
            {searchResult ? (
              <View style={styles.userCard}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {searchResult.displayName.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.userInfo}>
                  <Text style={styles.userName}>{searchResult.displayName}</Text>
                  <Text style={styles.userEmail}>{searchResult.email}</Text>
                </View>

                {existingConn?.status === 'accepted' ? (
                  <View style={styles.badgeSuccess}>
                    <Text style={styles.badgeSuccessText}>Connected</Text>
                  </View>
                ) : existingConn?.status === 'pending' ? (
                  <View style={styles.badgePending}>
                    <Text style={styles.badgePendingText}>
                      {existingConn.syncStatus === 'pending' && !isOnline
                        ? 'Waiting to send'
                        : 'Pending'}
                    </Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.connectBtn}
                    onPress={handleSendRequest}
                    disabled={actionLoadingId === 'search_send'}
                  >
                    {actionLoadingId === 'search_send' ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.connectBtnText}>+ Connect</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <Text style={styles.noResultText}>
                No user found for "{searchQuery}". Please check the email.
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Tabs Filter */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'requests' && styles.tabActive]}
          onPress={() => setActiveTab('requests')}
        >
          <Text style={[styles.tabText, activeTab === 'requests' && styles.tabTextActive]}>
            Requests ({connections.filter((c) => c.status === 'pending').length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'connected' && styles.tabActive]}
          onPress={() => setActiveTab('connected')}
        >
          <Text style={[styles.tabText, activeTab === 'connected' && styles.tabTextActive]}>
            Connected ({connections.filter((c) => c.status === 'accepted').length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'all' && styles.tabActive]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>All</Text>
        </TouchableOpacity>
      </View>

      {/* Connection List */}
      {isLoading ? (
        <View style={{ paddingTop: 12 }}>
          <LoadingSkeleton count={4} />
        </View>
      ) : filteredConnections.length === 0 ? (
        <EmptyStateView
          icon="👥"
          title={
            activeTab === 'requests'
              ? 'No Pending Requests'
              : activeTab === 'connected'
              ? 'No Connections Yet'
              : 'No Activity'
          }
          description={
            activeTab === 'requests'
              ? 'You do not have any incoming or outgoing pending connection requests.'
              : 'Connect with friends using their Gmail address above to start sharing group expenses.'
          }
        />
      ) : (
        <FlatList
          data={filteredConnections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isIncoming = item.targetProfileId === profile?.id;
            const isActing = actionLoadingId === item.id;

            return (
              <View style={styles.connectionCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(item.targetName || item.targetEmail).charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.cardTextCol}>
                    <Text style={styles.cardName}>{item.targetName || item.targetEmail}</Text>
                    <Text style={styles.cardEmail}>{item.targetEmail}</Text>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusPillText}>
                        {item.status === 'accepted'
                          ? 'Active Connection'
                          : item.status === 'pending'
                          ? isIncoming
                            ? 'Incoming Request'
                            : 'Request Sent'
                          : item.status === 'rejected'
                          ? 'Declined'
                          : item.status === 'blocked'
                          ? 'Blocked'
                          : 'Cancelled'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.actionRow}>
                  {isActing ? (
                    <ActivityIndicator size="small" color={theme.colors.light.brandPrimary} />
                  ) : item.status === 'pending' ? (
                    <>
                      {isIncoming ? (
                        <>
                          <TouchableOpacity
                            style={[styles.btnAction, styles.btnAccept]}
                            onPress={() => handleAccept(item)}
                          >
                            <Text style={styles.btnAcceptText}>Accept</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.btnAction, styles.btnReject]}
                            onPress={() => handleReject(item)}
                          >
                            <Text style={styles.btnRejectText}>Reject</Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <TouchableOpacity
                          style={[styles.btnAction, styles.btnCancel]}
                          onPress={() => handleCancel(item)}
                        >
                          <Text style={styles.btnCancelText}>Cancel Request</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  ) : item.status === 'accepted' ? (
                    <TouchableOpacity
                      style={[styles.btnAction, styles.btnBlock]}
                      onPress={() => handleBlock(item)}
                    >
                      <Text style={styles.btnBlockText}>Block</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  searchSection: {
    backgroundColor: theme.colors.light.surface1,
    padding: 16,
    borderBottomWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  searchSubtitle: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    marginTop: 4,
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    height: 44,
    color: theme.colors.light.inkPrimary,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  searchButton: {
    backgroundColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchButtonDisabled: {
    backgroundColor: theme.colors.light.borderStrong,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  searchResultContainer: {
    marginTop: 12,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.light.surface2,
    padding: 12,
    borderRadius: theme.radius.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.light.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: theme.colors.light.brandPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  userEmail: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
  },
  connectBtn: {
    backgroundColor: theme.colors.light.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  badgeSuccess: {
    backgroundColor: theme.colors.light.assetBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgeSuccessText: {
    color: theme.colors.light.assetPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  badgePending: {
    backgroundColor: theme.colors.light.liabilityBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgePendingText: {
    color: theme.colors.light.liabilityPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  noResultText: {
    fontSize: 13,
    color: theme.colors.light.inkTertiary,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 8,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: theme.colors.light.surface1,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  tab: {
    paddingVertical: 12,
    marginRight: 16,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: theme.colors.light.brandPrimary,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkTertiary,
  },
  tabTextActive: {
    color: theme.colors.light.brandPrimary,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  connectionCard: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTextCol: {
    flex: 1,
  },
  cardName: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  cardEmail: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
  },
  statusPill: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.light.inkTertiary,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.light.surface2,
    paddingTop: 8,
  },
  btnAction: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  btnAccept: {
    backgroundColor: theme.colors.light.assetPrimary,
  },
  btnAcceptText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 12,
  },
  btnReject: {
    backgroundColor: theme.colors.light.surface2,
  },
  btnRejectText: {
    color: '#EF4444',
    fontWeight: '600',
    fontSize: 12,
  },
  btnCancel: {
    backgroundColor: theme.colors.light.surface2,
  },
  btnCancelText: {
    color: theme.colors.light.inkSecondary,
    fontWeight: '600',
    fontSize: 12,
  },
  btnBlock: {
    backgroundColor: theme.colors.light.surface2,
  },
  btnBlockText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '500',
  },
});

