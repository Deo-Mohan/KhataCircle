/**
 * KhataCircle — Group Member Invitation & Status Screen
 * Screen 13 specification: Shows connected users, sends invites, and displays
 * human-readable statuses: Invited, Active, Declined, Removed, Left.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupMember, UserConnection } from '../types/index';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';

type RouteProps = RouteProp<RootStackParamList, 'InviteMembers'>;

export const GroupInviteScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation();
  const { groupId } = route.params;
  const { app, profile, isOnline, colors } = useApp();

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [connections, setConnections] = useState<UserConnection[]>([]);
  const [invitingEmail, setInvitingEmail] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!app || !profile) return;
    try {
      const [groupMembers, acceptedConns] = await Promise.all([
        app.groupRepo.getMembers(groupId),
        app.connectionRepo.getConnections(profile.id, 'accepted'),
      ]);
      setMembers(groupMembers);
      setConnections(acceptedConns);
    } catch (err) {
      console.warn('Failed to load group members/invitations:', err);
    }
  }, [app, profile, groupId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInviteUser = async (conn: UserConnection) => {
    if (!app || !profile) return;
    setInvitingEmail(conn.targetEmail);
    try {
      await app.groupRepo.createInvitation({
        groupId,
        inviterUserId: profile.id,
        inviterName: profile.displayName || profile.googleEmail,
        inviteeEmail: conn.targetEmail,
        inviteeDisplayName: conn.targetName,
      });
      await loadData();
      Alert.alert('Invitation Sent', `Sent Circle invitation to ${conn.targetEmail}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send invitation';
      Alert.alert('Error', message);
    } finally {
      setInvitingEmail(null);
    }
  };

  const getHumanReadableStatus = (member: GroupMember): { label: string; color: string; bg: string } => {
    switch (member.status) {
      case 'accepted':
        return { label: 'Active', color: theme.colors.light.assetPrimary, bg: theme.colors.light.assetBg };
      case 'invited':
        return {
          label: member.syncStatus === 'pending' && !isOnline ? 'Waiting to sync' : 'Invited',
          color: theme.colors.light.liabilityPrimary,
          bg: theme.colors.light.liabilityBg,
        };
      case 'declined':
        return { label: 'Declined', color: '#EF4444', bg: '#FEE2E2' };
      case 'removed':
        return { label: 'Removed', color: theme.colors.light.inkTertiary, bg: theme.colors.light.surface2 };
      case 'left':
        return { label: 'Left', color: theme.colors.light.inkTertiary, bg: theme.colors.light.surface2 };
      default:
        return { label: member.status, color: theme.colors.light.inkSecondary, bg: theme.colors.light.surface2 };
    }
  };

  // Find connected friends who are not yet members
  const memberEmails = new Set(members.map((m) => m.userEmail.toLowerCase()));
  const uninvitedConnections = connections.filter((c) => !memberEmails.has(c.targetEmail.toLowerCase()));

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <OfflineBanner />

      <FlatList
        data={members}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <Text style={[styles.header, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
              Circle Members & Invites
            </Text>
            <Text style={[styles.subHeader, { color: colors.inkSecondary }]}>
              Only accepted active members participate in shared expense cycles.
            </Text>

            {/* Invite from Connected Friends Section */}
            <View style={styles.inviteSection}>
              <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Invite Connected Friends</Text>
              {uninvitedConnections.length === 0 ? (
                <View style={styles.emptyNotice}>
                  <Text style={styles.emptyNoticeText}>
                    All your connected friends are already in this Circle, or you have no new connections.
                  </Text>
                  <TouchableOpacity
                    style={styles.connectLinkBtn}
                    onPress={() => (navigation as any).navigate('Connections')}
                  >
                    <Text style={styles.connectLinkText}>+ Search & Connect New Friends</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.connList}>
                  {uninvitedConnections.map((conn) => (
                    <View key={conn.id} style={styles.connRow}>
                      <View style={styles.connInfo}>
                        <Text style={styles.connName}>{conn.targetName || conn.targetEmail}</Text>
                        <Text style={styles.connEmail}>{conn.targetEmail}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.inviteBtn}
                        onPress={() => handleInviteUser(conn)}
                        disabled={invitingEmail === conn.targetEmail}
                      >
                        {invitingEmail === conn.targetEmail ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.inviteBtnText}>Invite</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 8 }]}>
              Current Roster ({members.length})
            </Text>
          </>
        }
        renderItem={({ item }) => {
          const statusInfo = getHumanReadableStatus(item);
          return (
            <View style={styles.memberCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(item.displayName || item.userEmail).charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.memberDetails}>
                <View style={styles.nameRow}>
                  <Text style={styles.memberName}>{item.displayName || item.userEmail}</Text>
                  {item.role === 'owner' && <Text style={styles.ownerBadge}>Owner</Text>}
                </View>
                <Text style={styles.memberEmail}>{item.userEmail}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
                <Text style={[styles.statusBadgeText, { color: statusInfo.color }]}>
                  {statusInfo.label}
                </Text>
              </View>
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
    backgroundColor: theme.colors.light.canvas,
  },
  content: {
    padding: 16,
  },
  header: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  subHeader: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    marginTop: 4,
    marginBottom: 16,
  },
  inviteSection: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginBottom: 8,
  },
  emptyNotice: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptyNoticeText: {
    fontSize: 13,
    color: theme.colors.light.inkTertiary,
    textAlign: 'center',
    marginBottom: 8,
  },
  connectLinkBtn: {
    paddingVertical: 4,
  },
  connectLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.light.brandPrimary,
  },
  connList: {
    gap: 8,
  },
  connRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.light.surface2,
  },
  connInfo: {
    flex: 1,
  },
  connName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  connEmail: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
  },
  inviteBtn: {
    backgroundColor: theme.colors.light.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  inviteBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.light.surface1,
    padding: 12,
    borderRadius: theme.radius.md,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.light.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
  },
  memberDetails: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  ownerBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
    backgroundColor: theme.colors.light.brandTint,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  memberEmail: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
