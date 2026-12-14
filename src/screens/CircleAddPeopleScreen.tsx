/**
 * KhataCircle — Circle Add People Screen
 * Displays active join code, QR code for quick scanning,
 * code rotation/revocation, open join toggle, and pending join requests.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Share,
  Switch,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { RouteProp, useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { CircleJoinToken, CircleJoinRequest, Group } from '../types/index';
import { theme } from '../utils/theme';
import { TagInput } from '../components/TagInput';
import { commitAllTagText } from '../utils/tagParser';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

type RouteProps = RouteProp<RootStackParamList, 'CircleAddPeople'>;

export const CircleAddPeopleScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { groupId } = route.params;
  const { app, profile, isDarkMode, themeMode, colors } = useApp();

  const [group, setGroup] = useState<Group | null>(null);
  const [activeToken, setActiveToken] = useState<CircleJoinToken | null>(null);
  const [requests, setRequests] = useState<CircleJoinRequest[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);
  const [openJoin, setOpenJoin] = useState<boolean>(false);
  const [pendingManualNames, setPendingManualNames] = useState<string[]>([]);
  const [newMemberName, setNewMemberName] = useState<string>('');

  const handleQuickAddMember = async () => {
    if (!app) return;
    const { nextTags: splitNames } = commitAllTagText(newMemberName, pendingManualNames);

    if (splitNames.length === 0) return;

    setIsActionLoading(true);
    try {
      for (const name of splitNames) {
        const safeSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const internalEmail = `${safeSlug}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}@circle.local`;
        await app.groupRepo.addMember({
          groupId,
          userEmail: internalEmail,
          displayName: name,
          status: 'accepted',
          role: 'member',
        });
      }
      setPendingManualNames([]);
      setNewMemberName('');
      const count = splitNames.length;
      Alert.alert(
        count > 1 ? 'Members Added' : 'Member Added',
        count > 1
          ? `${count} members were added to this Circle (${splitNames.join(', ')}). You can now split expenses with them.`
          : `"${splitNames[0]}" was added to this Circle. You can now split expenses with them.`
      );
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add member';
      Alert.alert('Error', msg);
    } finally {
      setIsActionLoading(false);
    }
  };

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [grp, token, reqs] = await Promise.all([
        app.groupRepo.getGroupById(groupId),
        app.groupRepo.getActiveJoinToken(groupId),
        app.groupRepo.getJoinRequests(groupId, 'pending'),
      ]);
      setGroup(grp);
      setOpenJoin(grp?.openJoinEnabled ?? false);
      setActiveToken(token);
      setRequests(reqs);
    } catch (err) {
      console.warn('Failed to load Circle Add People data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live-poll pending join requests every 5s while this screen is focused
  useFocusEffect(
    useCallback(() => {
      void loadData();
      const timer = setInterval(() => {
        if (!app) return;
        void app.groupRepo
          .getJoinRequests(groupId, 'pending')
          .then((reqs) => setRequests(reqs))
          .catch(() => {});
      }, 5000);
      return () => clearInterval(timer);
    }, [app, groupId, loadData])
  );

  const isOwner = group?.creatorProfileId === profile?.id;

  const handleGenerateNewCode = async () => {
    if (!app || !profile) return;
    setIsActionLoading(true);
    try {
      const newToken = await app.groupRepo.generateJoinToken(groupId, profile.id);
      setActiveToken(newToken);
      Alert.alert('New Code Generated', `Active code is now ${newToken.joinCode}. Previous code has been invalidated.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate code';
      Alert.alert('Error', message);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRevokeCode = async () => {
    if (!app || !activeToken) return;
    Alert.alert(
      'Revoke Join Code',
      'Are you sure you want to revoke this join code? No one will be able to join with it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setIsActionLoading(true);
            try {
              await app.groupRepo.revokeJoinToken(groupId);
              setActiveToken(null);
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : 'Failed to revoke code';
              Alert.alert('Error', message);
            } finally {
              setIsActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleShareCode = async () => {
    if (!activeToken || !group) return;
    try {
      const message = `Join my KhataCircle "${group.title}" using code: ${activeToken.joinCode}\n\nOr open KhataCircle and enter the code to request joining!`;
      await Share.share({
        message,
        title: `Join ${group.title} on KhataCircle`,
      });
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  const handleToggleOpenJoin = async (val: boolean) => {
    if (!app) return;
    setOpenJoin(val);
    try {
      await app.groupRepo.setOpenJoinMode(groupId, val);
    } catch (err: unknown) {
      setOpenJoin(!val);
      const message = err instanceof Error ? err.message : 'Failed to update join mode';
      Alert.alert('Error', message);
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'accept' | 'reject') => {
    if (!app || !profile) return;
    setIsActionLoading(true);
    try {
      await app.groupRepo.respondToJoinRequest(requestId, action);
      await loadData();
      Alert.alert('Success', `Join request ${action === 'accept' ? 'accepted' : 'rejected'}.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to ${action} request`;
      Alert.alert('Error', message);
    } finally {
      setIsActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  // Payload encoded into the QR code
  const qrPayload = activeToken
    ? `khatacircle://join?code=${activeToken.joinCode}&circle=${groupId}`
    : '';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header Info */}
      <View style={[styles.headerBox, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={[styles.circleName, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
              {group?.title || 'Circle'}
            </Text>
            <Text style={[styles.circleSubtitle, { color: colors.inkSecondary }]}>
              Invite members via Join Code or QR scan
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.workspacePill, { backgroundColor: colors.brandPrimary }]}
            onPress={() => navigation.navigate('GroupWorkspace', { groupId })}
            activeOpacity={0.8}
          >
            <Text style={styles.workspacePillText}>🚀 Open Group</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* QR & Code Card */}
      <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        {activeToken ? (
          <View style={styles.qrSection}>
            <View style={styles.qrWrapper}>
              <QRCode
                value={qrPayload}
                size={200}
                color="#0F172A"
                backgroundColor="#FFFFFF"
              />
            </View>

            <Text style={[styles.codeLabel, { color: colors.inkTertiary }]}>JOIN CODE</Text>
            <View style={[styles.codeBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.codeText, { color: colors.inkPrimary }]}>{activeToken.joinCode}</Text>
            </View>
            <Text style={[styles.codeExpiryHint, { color: colors.inkSecondary }]}>
              Share this code or let people scan the QR
            </Text>

            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary, { backgroundColor: colors.brandPrimary }]}
                onPress={handleShareCode}
                activeOpacity={0.8}
              >
                <Text style={styles.btnPrimaryText}>Share Code</Text>
              </TouchableOpacity>

              {isOwner && (
                <TouchableOpacity
                  style={[
                    styles.btn,
                    styles.btnSecondary,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                  ]}
                  onPress={handleGenerateNewCode}
                  disabled={isActionLoading}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.btnSecondaryText, { color: colors.inkPrimary }]}>New Code</Text>
                </TouchableOpacity>
              )}
            </View>

            {isOwner && (
              <TouchableOpacity
                style={styles.revokeBtn}
                onPress={handleRevokeCode}
                disabled={isActionLoading}
              >
                <Text style={[styles.revokeBtnText, { color: colors.liabilityPrimary }]}>
                  Revoke Current Code
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.noCodeSection}>
            <Text style={[styles.noCodeText, { color: colors.inkSecondary }]}>
              No active join code for this Circle.
            </Text>
            {isOwner && (
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary, { marginTop: 16, backgroundColor: colors.brandPrimary }]}
                onPress={handleGenerateNewCode}
                disabled={isActionLoading}
              >
                <Text style={styles.btnPrimaryText}>Generate Join Code</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Circle Settings (Owner only) */}
      {isOwner && (
        <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.switchTitle, { color: colors.inkPrimary }]}>Open Join Mode</Text>
              <Text style={[styles.switchSubtitle, { color: colors.inkSecondary }]}>
                Allow users with code to join automatically without owner approval
              </Text>
            </View>
            <Switch
              value={openJoin}
              onValueChange={handleToggleOpenJoin}
              trackColor={{ false: colors.borderSubtle, true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>
      )}

      {/* Manual Member Addition (For Personal Record / Offline Use) */}
      <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.manualAddTitle, { color: colors.inkPrimary }]}>Write Member Name on Your Own</Text>
        <Text style={[styles.manualAddSubtitle, { color: colors.inkSecondary }]}>
          Type a name and press Enter or comma (,) to create pills. Tap × or Backspace on an empty field to remove.
        </Text>
        <View style={styles.manualAddStack}>
          <TagInput
            tags={pendingManualNames}
            onChangeTags={setPendingManualNames}
            inputValue={newMemberName}
            onChangeInput={setNewMemberName}
            placeholder="e.g. Rahul, Priya, Amit..."
            isDarkMode={isDarkMode}
          />
          <TouchableOpacity
            style={[
              styles.manualAddBtn,
              pendingManualNames.length === 0 && !newMemberName.trim() && styles.manualAddBtnDisabled,
            ]}
            disabled={(pendingManualNames.length === 0 && !newMemberName.trim()) || isActionLoading}
            onPress={handleQuickAddMember}
          >
            <Text style={styles.manualAddBtnText}>
              + Add {pendingManualNames.length > 0 ? `(${pendingManualNames.length + (newMemberName.trim() ? 1 : 0)}) ` : ''}Member
              {pendingManualNames.length + (newMemberName.trim() ? 1 : 0) === 1 ? '' : 's'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pending Requests Section */}
      <View style={[styles.sectionHeader, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <Text style={styles.sectionTitle}>
          Pending Join Requests ({requests.length})
        </Text>
        <TouchableOpacity onPress={() => void loadData()} activeOpacity={0.7}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.brandPrimary }}>↻ Refresh</Text>
        </TouchableOpacity>
      </View>

      {requests.length === 0 ? (
        <View style={styles.emptyRequestsBox}>
          <Text style={styles.emptyRequestsText}>No pending requests right now.</Text>
        </View>
      ) : (
        requests.map((req) => (
          <View key={req.id} style={styles.requestCard}>
            <View style={styles.requestInfo}>
              <Text style={styles.requestName}>{req.applicantDisplayName}</Text>
              {req.applicantShortId ? (
                <Text style={styles.requestShortId}>{req.applicantShortId}</Text>
              ) : null}
            </View>

            {isOwner && (
              <View style={styles.requestActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.rejectBtn]}
                  onPress={() => handleRespondRequest(req.id, 'reject')}
                  disabled={isActionLoading}
                >
                  <Text style={styles.rejectBtnText}>Decline</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.acceptBtn]}
                  onPress={() => handleRespondRequest(req.id, 'accept')}
                  disabled={isActionLoading}
                >
                  <Text style={styles.acceptBtnText}>Accept</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))
      )}

      {/* Quick Jump to Workspace */}
      <TouchableOpacity
        style={styles.goToWorkspaceBtn}
        onPress={() => navigation.navigate('GroupWorkspace', { groupId })}
        activeOpacity={0.8}
      >
        <Text style={styles.goToWorkspaceBtnText}>🚀 Enter Group Workspace</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  headerBox: {
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  workspacePill: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  workspacePillText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  goToWorkspaceBtn: {
    marginTop: 20,
    backgroundColor: '#0F172A',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goToWorkspaceBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  circleName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  circleSubtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  qrSection: {
    alignItems: 'center',
  },
  qrWrapper: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 16,
  },
  codeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  codeBox: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 8,
  },
  codeText: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 3,
    fontFamily: 'monospace',
  },
  codeExpiryHint: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnPrimary: {
    backgroundColor: theme.colors.light.brandPrimary,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
  },
  btnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  btnSecondary: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
  },
  btnSecondaryText: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '600',
  },
  revokeBtn: {
    marginTop: 14,
    paddingVertical: 6,
  },
  revokeBtnText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '600',
  },
  noCodeSection: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  noCodeText: {
    fontSize: 14,
    color: '#64748B',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  switchSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  sectionHeader: {
    marginVertical: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyRequestsBox: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyRequestsText: {
    fontSize: 14,
    color: '#94A3B8',
  },
  requestCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  requestInfo: {
    flex: 1,
  },
  requestName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  requestShortId: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontFamily: 'monospace',
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  rejectBtn: {
    backgroundColor: '#FEE2E2',
  },
  rejectBtnText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
  },
  acceptBtn: {
    backgroundColor: '#DCFCE7',
  },
  acceptBtnText: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '600',
  },

  // Manual Member Add styles
  manualAddTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  manualAddSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
    marginBottom: 12,
  },
  manualAddRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualAddStack: {
    gap: 10,
  },
  manualInput: {
    flex: 1,
    height: 44,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: '#0F172A',
  },
  manualAddBtn: {
    backgroundColor: '#3B82F6',
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualAddBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  manualAddBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
